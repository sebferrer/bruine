import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SourceSpec } from '../../dsp/types';
import { AtelierService } from '../atelier/atelier.service';
import { PlayerService } from '../core/player.service';
import { SharedService } from '../core/shared.service';
import { COLORS, layerColors } from '../core/sounds';
import { I18nService } from '../i18n/i18n.service';
import { LISTEN_URL } from '../platform';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';

/**
 * L'onglet d'un son reçu par un lien : une sorte d'atelier en lecture seule, le temps d'écouter.
 * On l'enregistre dans ses mélanges, on le reprend dans l'atelier, ou on le laisse.
 */
@Component({
  selector: 'b-shared',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoiseDisc, Icon, RouterLink],
  template: `
    @if (shared.mix(); as mix) {
      <p class="eyebrow">{{ i18n.t('shared.eyebrow') }}</p>
      <h1 class="page-title">{{ mix.name || i18n.t('player.untitled') }}</h1>
      <p class="intro">{{ i18n.t('shared.intro') }}</p>

      <div class="stage">
        <button
          type="button"
          class="disc"
          (click)="shared.toggle()"
          [attr.aria-pressed]="playing()"
          [attr.aria-label]="playing() ? i18n.t('player.pause') : i18n.t('player.play')"
        >
          <b-disc [colors]="colors()" [size]="168" [live]="playing()" [halo]="current()" />
          <span class="badge" aria-hidden="true"><b-icon [name]="playing() ? 'pause' : 'play'" [size]="24" /></span>
        </button>
      </div>

      <h2 class="section-title">{{ mix.layers.length === 1 ? i18n.t('listen.layer') : i18n.t('listen.layers', { count: mix.layers.length }) }}</h2>
      <ul class="layers">
        @for (layer of mix.layers; track layer.id) {
          <li [class.muted]="layer.muted">
            <span class="dot" [style.background]="hue(layer.source)" aria-hidden="true"></span>
            <span class="what">
              <span class="color">{{ colorName(layer.source) }}</span>
              <span class="variant">{{ variantName(layer.source) }}</span>
            </span>
            <span class="gain">{{ i18n.percent(layer.gain) }}</span>
          </li>
        }
      </ul>

      <div class="actions">
        <button type="button" class="btn solid wide" (click)="shared.save()">{{ i18n.t('shared.save') }}</button>
        <button type="button" class="btn wide" (click)="edit()">{{ i18n.t('shared.edit') }}</button>
        <button type="button" class="tertiary" (click)="shared.dismiss()">{{ i18n.t('shared.dismiss') }}</button>
      </div>
    } @else {
      <h1 class="page-title">{{ i18n.t('shared.eyebrow') }}</h1>
      <p class="intro">{{ shared.invalid() ? i18n.t('shared.invalid') : i18n.t('shared.none') }}</p>
      <a class="btn back" [routerLink]="listenUrl">{{ i18n.t('nav.listen') }}</a>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 18px var(--gutter) 0;
    }
    .eyebrow {
      margin: 0 0 2px;
      color: var(--ink-3);
      font-size: 14px;
      font-weight: 600;
    }
    .intro {
      margin: 8px 0 0;
      color: var(--ink-2);
    }
    .stage {
      display: grid;
      place-items: center;
      padding: 18px 0 8px;
    }
    .disc {
      position: relative;
      display: grid;
      place-items: center;
      width: 206px;
      height: 206px;
      border-radius: 50%;
    }
    .disc b-disc {
      transition: transform 0.15s;
    }
    .disc:active b-disc {
      transform: scale(0.97);
    }
    .badge {
      position: absolute;
      left: calc(50% + 59px - 24px);
      top: calc(50% + 59px - 24px);
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: var(--primary);
      color: var(--on-primary);
    }
    .layers {
      list-style: none;
      margin: 10px 0 0;
      padding: 0;
    }
    .layers li {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 56px;
      border-bottom: 1px solid var(--line);
    }
    .layers li.muted {
      opacity: 0.45;
    }
    .dot {
      width: 22px;
      height: 22px;
      flex: none;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1px var(--disc-edge);
    }
    .what {
      flex: 1;
      min-width: 0;
    }
    .color {
      display: block;
      font-weight: 600;
    }
    .variant {
      display: block;
      color: var(--ink-3);
      font-size: 14px;
    }
    .gain {
      color: var(--ink-2);
      font-size: 14px;
      font-variant-numeric: tabular-nums;
    }
    .back {
      margin-top: 20px;
    }
    .actions {
      display: grid;
      justify-items: center;
      gap: 8px;
      margin-top: 24px;
    }
  `,
})
export class SharedPage implements OnInit {
  protected readonly shared = inject(SharedService);
  protected readonly i18n = inject(I18nService);
  private readonly player = inject(PlayerService);
  private readonly atelier = inject(AtelierService);
  private readonly router = inject(Router);

  protected readonly listenUrl = LISTEN_URL;
  protected readonly colors = computed(() => layerColors(this.shared.mix()?.layers ?? []));
  protected readonly current = computed(() => this.player.isCurrent('shared'));
  protected readonly playing = computed(() => this.player.isPlaying('shared'));

  async ngOnInit(): Promise<void> {
    // Sur le site, le son est dans l'adresse : https://bruine.app/shared#<code>
    const code = location.hash.slice(1);
    if (code) await this.shared.receive(code);
  }

  protected hue(source: SourceSpec): string {
    return source.kind === 'noise' ? COLORS[source.color].hue : 'var(--ink-3)';
  }

  protected colorName(source: SourceSpec): string {
    return source.kind === 'noise' ? this.i18n.t(`colors.${source.color}.name`) : '';
  }

  protected variantName(source: SourceSpec): string {
    return source.kind === 'noise' ? this.i18n.t(`variants.${source.color}.${source.variant}.name`) : '';
  }

  /** Reprendre le son dans l'atelier : l'onglet du partage n'a plus lieu d'être. */
  protected edit(): void {
    const mix = this.shared.mix();
    if (!mix) return;
    const wasPlaying = this.player.isPlaying('shared');
    this.atelier.loadFrom({ id: 'shared', kind: 'mine', layers: mix.layers, name: mix.name }, null, mix.name, mix.name || undefined);
    this.shared.mix.set(null);
    void this.router.navigateByUrl('/studio');
    if (wasPlaying) this.atelier.play();
  }
}
