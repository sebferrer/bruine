import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NoiseColor } from '../../dsp/types';
import { AtelierService } from '../atelier/atelier.service';
import { amountFromFilter, describeLighten, describeSoften, filterFromAmount, LIGHTEN, SOFTEN } from '../core/filter-amount';
import { LibraryService } from '../core/library.service';
import { PlayerService } from '../core/player.service';
import { COLORS, layerColors, Sound, traceColor } from '../core/sounds';
import { DEFAULT_TWEAK, SoundTweak, StoreService } from '../core/store.service';
import { formatPercent, UiService } from '../core/ui.service';
import { Sheet } from '../ui/sheet';
import { Slider } from '../ui/slider';
import { Spectrum } from '../ui/spectrum';

/** Réglages rapides d'un son : volume, aigus, graves. Le son lui-même n'est pas modifié. */
@Component({
  selector: 'b-sound-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Sheet, Slider, Spectrum, RouterLink],
  template: `
    <b-sheet [title]="sound()?.name ?? ''" [open]="open()" (openChange)="onOpen($event)">
      @if (sound(); as s) {
        <p class="hint">{{ s.hint }}@if (color(); as c) {<span class="slope">, {{ c.slope }}</span>}</p>
        <div class="spectrum">
          <b-spectrum [height]="110" [color]="trace()" [guide]="guide()" hint="" />
          @if (!player.isPlaying(s.id)) {
            <button type="button" class="idle" (click)="library.tap(s)">Lancer ce son pour voir son spectre</button>
          }
        </div>

        <div class="controls" [style.--fill]="fill()">
          <b-slider label="Volume" [value]="tweak().volume" (valueChange)="set({ volume: $event })" [min]="0" [max]="1" [format]="percent" />
          <b-slider
            label="Adoucir les aigus"
            [value]="soften()"
            (valueChange)="set({ lowpass: fromAmount($event, softenRange) })"
            offAt="min"
            offLabel="aucun"
            [format]="describeSoften"
          />
          <b-slider
            label="Alléger les graves"
            [value]="lighten()"
            (valueChange)="set({ highpass: fromAmount($event, lightenRange) })"
            offAt="min"
            offLabel="aucun"
            [format]="describeLighten"
          />
        </div>

        <div class="actions">
          <button type="button" class="btn" (click)="toAtelier(s)">Modifier ce son</button>
          @if (color(); as c) {
            <a class="btn" [routerLink]="['/comprendre', c.lesson]" (click)="ui.soundSheet.set(null)">D'où vient ce son&nbsp;?</a>
          }
        </div>
        @if (modified() || s.kind === 'mine') {
          <div class="foot">
            @if (modified()) {
              <button type="button" class="tertiary" (click)="library.resetTweak(s)">Réglages d'origine</button>
            }
            @if (s.kind === 'mine') {
              @if (confirmDelete()) {
                <span class="confirm">
                  Supprimer «&nbsp;{{ s.name }}&nbsp;»&nbsp;?
                  <button type="button" class="tertiary danger" (click)="remove(s)">Oui</button>
                  <button type="button" class="tertiary" (click)="confirmDelete.set(false)">Non</button>
                </span>
              } @else {
                <button type="button" class="tertiary danger" (click)="confirmDelete.set(true)">Supprimer ce mélange</button>
              }
            }
          </div>
        }
      }
    </b-sheet>
  `,
  styles: `
    .hint {
      margin: -6px 0 14px;
      color: var(--ink-2);
      font-size: 15px;
    }
    .slope {
      color: var(--ink-3);
    }
    .spectrum {
      position: relative;
      margin: 0 0 16px;
      padding: 10px 8px 4px;
      border-radius: 14px;
      background: var(--panel);
      overflow: hidden;
    }
    .idle {
      position: absolute;
      inset: 0;
      color: var(--ink);
      font-size: 14px;
      font-weight: 600;
    }
    .controls {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 20px;
    }
    .actions .btn:only-child {
      grid-column: span 2;
    }
    .foot {
      display: flex;
      flex-wrap: wrap;
      gap: 0 22px;
      margin-top: 10px;
    }
    .confirm {
      display: flex;
      align-items: center;
      gap: 14px;
      color: var(--ink-2);
      font-size: 15px;
    }
  `,
})
export class SoundSheet {
  protected readonly library = inject(LibraryService);
  protected readonly player = inject(PlayerService);
  protected readonly ui = inject(UiService);
  private readonly store = inject(StoreService);
  private readonly atelier = inject(AtelierService);
  private readonly router = inject(Router);

  protected readonly softenRange = SOFTEN;
  protected readonly lightenRange = LIGHTEN;
  protected readonly fromAmount = filterFromAmount;
  protected readonly describeSoften = describeSoften;
  protected readonly describeLighten = describeLighten;
  protected readonly percent = formatPercent;

  protected readonly confirmDelete = signal(false);
  protected readonly open = computed(() => this.ui.soundSheet() !== null);
  protected readonly sound = computed(() => {
    const id = this.ui.soundSheet();
    return id ? this.library.find(id) : undefined;
  });
  protected readonly tweak = computed(() => {
    const s = this.sound();
    return s ? this.store.tweakFor(s.id) : DEFAULT_TWEAK;
  });
  protected readonly modified = computed(() => {
    const s = this.sound();
    return !!s && s.id in this.store.tweaks();
  });
  protected readonly soften = computed(() => amountFromFilter(this.tweak().lowpass, SOFTEN));
  protected readonly lighten = computed(() => amountFromFilter(this.tweak().highpass, LIGHTEN));
  protected readonly color = computed(() => {
    const s = this.sound();
    if (!s || s.kind !== 'color') return null;
    const src = s.layers[0].source;
    return src.kind === 'noise' ? COLORS[src.color] : null;
  });
  private readonly main = computed(() => {
    const parts = layerColors(this.sound()?.layers ?? []);
    return [...parts].sort((a, b) => b.weight - a.weight)[0]?.color as NoiseColor | undefined;
  });
  protected readonly trace = computed(() => (this.main() ? traceColor(this.main()!) : 'ink'));
  /** Remplissage des curseurs : la couleur du son, sauf le blanc et le gris, trop pâles. */
  protected readonly fill = computed(() => {
    const c = this.main();
    return !c || c === 'white' || c === 'grey' ? 'var(--ink)' : COLORS[c].hue;
  });
  protected readonly guide = computed(() => {
    const id = this.color()?.id;
    const slopes: Partial<Record<NoiseColor, number>> = { white: 0, pink: -3, brown: -6, blue: 3, violet: 6 };
    return id ? (slopes[id] ?? null) : null;
  });

  protected onOpen(open: boolean): void {
    if (!open) {
      this.ui.soundSheet.set(null);
      this.confirmDelete.set(false);
    }
  }

  protected set(change: Partial<SoundTweak>): void {
    const s = this.sound();
    if (!s) return;
    this.library.setTweak(s, { ...this.tweak(), ...change });
  }

  protected toAtelier(s: Sound): void {
    this.atelier.loadFrom(s, this.library.mixIdOf(s));
    this.ui.soundSheet.set(null);
    void this.router.navigateByUrl('/atelier');
  }

  protected remove(s: Sound): void {
    const id = this.library.mixIdOf(s);
    if (!id) return;
    if (this.player.isCurrent(s.id)) this.player.stop();
    this.store.deleteMix(id);
    this.ui.soundSheet.set(null);
    this.confirmDelete.set(false);
  }
}
