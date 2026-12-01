import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NoiseColor } from '../../dsp/types';
import { AtelierService } from '../atelier/atelier.service';
import { ExportSheet } from '../atelier/export-sheet';
import { amountFromFilter, filterFromAmount, filterIsOff, freqFromAmount, LIGHTEN, SOFTEN } from '../core/filter-amount';
import { LibraryService } from '../core/library.service';
import { SharedService } from '../core/shared.service';
import { PlayerService } from '../core/player.service';
import { COLORS, layerColors, Sound, traceColor } from '../core/sounds';
import { DEFAULT_TWEAK, SoundTweak, StoreService } from '../core/store.service';
import { UiService } from '../core/ui.service';
import { I18nService } from '../i18n/i18n.service';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { Slider } from '../ui/slider';
import { Spectrum } from '../ui/spectrum';

const SLOPES: Partial<Record<NoiseColor, number>> = { white: 0, pink: -3, brown: -6, black: -9, blue: 3, violet: 6, velvet: 0 };

/** Réglages rapides d'un son : favori, volume, aigus, graves. Le son lui-même n'est pas modifié. */
@Component({
  selector: 'b-sound-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ExportSheet, Sheet, Slider, Spectrum, Icon],
  template: `
    <b-sheet [title]="sound() ? library.label(sound()!) : ''" [open]="open()" (openChange)="onOpen($event)">
      @if (sound(); as s) {
        <div class="intro">
          <p class="hint">{{ library.hint(s) }}@if (s.color) {<span class="slope">{{ i18n.comma() }}{{ i18n.t('colors.' + s.color + '.slope') }}</span>}</p>
          <button
            type="button"
            class="fav"
            [class.on]="favorite()"
            (click)="toggleFavorite(s)"
            [attr.aria-pressed]="favorite()"
          >
            <b-icon [name]="favorite() ? 'starFilled' : 'star'" [size]="20" />
            {{ favorite() ? i18n.t('sheet.unfavorite') : i18n.t('sheet.favorite') }}
          </button>
        </div>
        <div class="spectrum">
          <b-spectrum [height]="110" [color]="trace()" [guide]="guide()" [layers]="s.layers" hint="" />
          @if (!player.isPlaying(s.id)) {
            <button type="button" class="idle" (click)="library.tap(s)">{{ i18n.t('sheet.launch') }}</button>
          }
        </div>

        <div class="controls" [style.--fill]="fill()">
          <b-slider
            [label]="i18n.t('sheet.volume')"
            [value]="tweak().volume"
            (valueChange)="set({ volume: $event })"
            [min]="0"
            [max]="1"
            [format]="percent"
          />
          <b-slider
            [label]="i18n.t('sheet.soften')"
            [value]="soften()"
            (valueChange)="set({ lowpass: fromAmount($event, softenRange) })"
            offAt="min"
            [offLabel]="i18n.t('sheet.none')"
            [format]="describeSoften"
          />
          <b-slider
            [label]="i18n.t('sheet.lighten')"
            [value]="lighten()"
            (valueChange)="set({ highpass: fromAmount($event, lightenRange) })"
            offAt="min"
            [offLabel]="i18n.t('sheet.none')"
            [format]="describeLighten"
          />
        </div>

        <div class="actions">
          <button type="button" class="btn edit" (click)="toAtelier(s)">{{ i18n.t('sheet.edit') }}</button>
          <button type="button" class="btn" (click)="exportOpen.set(true)">{{ i18n.t('export.title') }}</button>
          <button type="button" class="btn" (click)="share(s)">
            <b-icon name="share" [size]="18" />
            {{ i18n.t('sheet.share') }}
          </button>
        </div>
        @if (modified() || s.kind === 'mine') {
          <div class="foot">
            @if (modified()) {
              <button type="button" class="tertiary" (click)="library.resetTweak(s)">{{ i18n.t('sheet.reset') }}</button>
            }
            @if (s.kind === 'mine') {
              @if (confirmDelete()) {
                <span class="confirm">
                  {{ i18n.t('sheet.deleteConfirm', { name: library.label(s) }) }}
                  <button type="button" class="tertiary danger" (click)="remove(s)">{{ i18n.t('sheet.yes') }}</button>
                  <button type="button" class="tertiary" (click)="confirmDelete.set(false)">{{ i18n.t('sheet.no') }}</button>
                </span>
              } @else {
                <button type="button" class="tertiary danger" (click)="confirmDelete.set(true)">{{ i18n.t('sheet.deleteMix') }}</button>
              }
            }
          </div>
        }
      }
    </b-sheet>
    <!-- Par-dessus la feuille du son : le retour ramène à la feuille -->
    <b-export-sheet [(open)]="exportOpen" [scene]="exportScene()" [name]="sound() ? library.label(sound()!) : ''" />
  `,
  styles: `
    .intro {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      margin: -6px 0 12px;
    }
    .hint {
      margin: 0;
      padding-top: 8px;
      color: var(--ink-2);
      font-size: 15px;
    }
    .slope {
      color: var(--ink-3);
    }
    .fav {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex: none;
      min-height: 40px;
      padding: 0 12px 0 10px;
      border-radius: 20px;
      background: var(--panel);
      color: var(--ink-2);
      font-size: 14px;
      font-weight: 600;
    }
    .fav.on {
      color: var(--ink);
    }
    .fav.on b-icon {
      color: #d9a21b;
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
      gap: 8px;
      margin-top: 20px;
    }
    .actions .edit {
      grid-column: 1 / -1;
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
      flex-wrap: wrap;
      gap: 0 14px;
      color: var(--ink-2);
      font-size: 15px;
    }
  `,
})
export class SoundSheet {
  protected readonly library = inject(LibraryService);
  protected readonly player = inject(PlayerService);
  protected readonly ui = inject(UiService);
  protected readonly i18n = inject(I18nService);
  private readonly store = inject(StoreService);
  private readonly atelier = inject(AtelierService);
  private readonly router = inject(Router);
  private readonly shared = inject(SharedService);

  protected readonly softenRange = SOFTEN;
  protected readonly lightenRange = LIGHTEN;
  protected readonly fromAmount = filterFromAmount;
  protected readonly percent = (v: number) => this.i18n.percent(v);
  protected readonly describeSoften = (a: number) =>
    filterIsOff(a) ? this.i18n.t('sheet.none') : this.i18n.t('sheet.above', { freq: this.i18n.hz(freqFromAmount(a, SOFTEN)) });
  protected readonly describeLighten = (a: number) =>
    filterIsOff(a) ? this.i18n.t('sheet.none') : this.i18n.t('sheet.below', { freq: this.i18n.hz(freqFromAmount(a, LIGHTEN)) });

  protected readonly confirmDelete = signal(false);
  protected readonly exportOpen = signal(false);
  /** Le son tel qu'on l'entend (avec ses réglages rapides), au niveau de référence. */
  protected readonly exportScene = computed(() => {
    const s = this.sound();
    if (!s) return null;
    const item = this.library.playable(s);
    return { layers: item.layers, master: item.master ?? { gain: 1 } };
  });
  protected readonly open = computed(() => this.ui.soundSheet() !== null);
  protected readonly sound = computed(() => {
    const id = this.ui.soundSheet();
    return id ? this.library.find(id) : undefined;
  });
  protected readonly favorite = computed(() => {
    const s = this.sound();
    return !!s && this.store.favorites().includes(s.id);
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
  private readonly main = computed(() => {
    const parts = layerColors(this.sound()?.layers ?? []);
    return [...parts].sort((a, b) => b.weight - a.weight)[0]?.color as NoiseColor | undefined;
  });
  protected readonly trace = computed(() => (this.main() ? traceColor(this.main()!) : 'ink'));
  /** Remplissage des curseurs : la couleur du son, sauf les plus pâles ou les plus sombres. */
  protected readonly fill = computed(() => {
    const c = this.main();
    return !c || c === 'white' || c === 'grey' || c === 'black' ? 'var(--ink)' : COLORS[c].hue;
  });
  protected readonly guide = computed(() => {
    const c = this.sound()?.color;
    return c ? (SLOPES[c] ?? null) : null;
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

  protected toggleFavorite(s: Sound): void {
    this.store.toggleFavorite(s.id);
  }

  protected toAtelier(s: Sound): void {
    this.atelier.loadFrom(s, this.library.mixIdOf(s), this.library.label(s));
    this.ui.soundSheet.set(null);
    void this.router.navigateByUrl('/studio');
  }

  /** Le son tel qu'on l'entend, réglages rapides compris (dans les filtres généraux du lien). */
  protected share(s: Sound): void {
    const tweak = this.tweak();
    const layers = s.layers.map((l) => ({
      ...l,
      gain: Math.min(1, l.gain * tweak.volume),
      ...(tweak.lowpass.on && (!l.lowpass?.on || tweak.lowpass.freq < l.lowpass.freq) ? { lowpass: tweak.lowpass } : {}),
      ...(tweak.highpass.on && (!l.highpass?.on || tweak.highpass.freq > l.highpass.freq) ? { highpass: tweak.highpass } : {}),
    }));
    void this.shared.share(this.library.label(s), layers);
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
