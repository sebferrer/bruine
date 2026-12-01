import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { VELVET_DENSITY } from '../../dsp/layer';
import { FILTER_MODES, FilterMode, LayerSpec, NoiseColor } from '../../dsp/types';
import { amountFromFilter, filterFromAmount, filterIsOff, freqFromAmount, LIGHTEN, SOFTEN } from '../core/filter-amount';
import { COLORS, layerColors, VARIANTS } from '../core/sounds';
import { I18nService } from '../i18n/i18n.service';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';
import { Slide } from '../ui/slide';
import { Slider } from '../ui/slider';

/** Une couche de l'atelier : sa couleur, son volume, ses filtres. La couleur se choisit dans une feuille. */
@Component({
  selector: 'b-layer-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoiseDisc, Slider, Icon, Slide, NgTemplateOutlet],
  templateUrl: './layer-editor.html',
  styleUrl: './layer-editor.css',
  host: { '[class.muted]': 'layer().muted' },
})
export class LayerEditor {
  readonly layer = input.required<LayerSpec>();
  readonly index = input(0);
  readonly live = input(false);
  /** Une modification de la couche. Pas « change » : l'événement natif des curseurs remonterait jusqu'ici. */
  readonly edit = output<Partial<LayerSpec>>();
  readonly remove = output<void>();
  /** Ouvrir la feuille « couleur et façon ». */
  readonly pick = output<void>();

  protected readonly i18n = inject(I18nService);
  protected readonly open = signal(false);
  protected readonly modes = FILTER_MODES;
  protected readonly modeLabel: Record<FilterMode, string> = {
    svf: 'effects.sharp',
    svf12: 'effects.medium',
    onepole: 'effects.gentle',
  };

  protected readonly color = computed<NoiseColor>(() => {
    const src = this.layer().source;
    return src.kind === 'noise' ? src.color : 'grey';
  });
  protected readonly variant = computed(() => {
    const src = this.layer().source;
    const id = src.kind === 'noise' ? src.variant : '';
    const list = VARIANTS[this.color()];
    return list.includes(id) ? id : list[0];
  });
  protected readonly colorName = computed(() => this.i18n.t(`colors.${this.color()}.name`));
  protected readonly variantName = computed(() => this.i18n.t(`variants.${this.color()}.${this.variant()}.name`));
  protected readonly isVelvet = computed(() => this.color() === 'velvet');
  protected readonly density = computed(() => {
    const src = this.layer().source;
    return src.kind === 'noise' ? (src.velvetDensity ?? VELVET_DENSITY) : VELVET_DENSITY;
  });
  /** Le cercle tient compte des filtres, comme sur l'écran Écouter. */
  protected readonly disc = computed(() => layerColors([{ ...this.layer(), muted: false }]));
  /** Remplissage des curseurs : la couleur de la couche, sauf les plus pâles ou les plus sombres. */
  protected readonly fill = computed(() => {
    const c = this.color();
    return c === 'white' || c === 'grey' || c === 'black' ? 'var(--ink)' : COLORS[c].hue;
  });
  protected readonly soften = computed(() => amountFromFilter(this.layer().lowpass, SOFTEN));
  protected readonly lighten = computed(() => amountFromFilter(this.layer().highpass, LIGHTEN));

  /** Résumé des effets actifs, affiché quand le panneau est replié. */
  protected readonly summary = computed(() => {
    const l = this.layer();
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(`layer.summary.${key}`, params);
    const parts: string[] = [];
    if (l.lowpass?.on) parts.push(t('soften'));
    if (l.highpass?.on) parts.push(t('lighten'));
    if (l.tilt) parts.push(l.tilt < 0 ? t('darker') : t('brighter'));
    if ((l.width ?? 1) < 0.99) parts.push(t('width', { value: this.i18n.percent(l.width ?? 1) }));
    if (l.swell) parts.push(t('swell'));
    return this.i18n.list(parts);
  });

  protected readonly Math = Math;
  protected readonly percent = (v: number) => this.i18n.percent(v);
  protected readonly tiltText = (v: number) => (Math.abs(v) < 0.05 ? this.i18n.t('effects.neutral') : this.i18n.db(v));
  protected readonly clicks = (v: number) => this.i18n.t('effects.clicks', { value: Math.round(v) });
  protected readonly describeSoften = (a: number) =>
    filterIsOff(a) ? this.i18n.t('effects.none') : this.i18n.t('sheet.above', { freq: this.i18n.hz(freqFromAmount(a, SOFTEN)) });
  protected readonly describeLighten = (a: number) =>
    filterIsOff(a) ? this.i18n.t('effects.none') : this.i18n.t('sheet.below', { freq: this.i18n.hz(freqFromAmount(a, LIGHTEN)) });

  protected setSoften(amount: number): void {
    const mode = this.layer().lowpass?.mode;
    this.edit.emit({ lowpass: { ...filterFromAmount(amount, SOFTEN), mode } });
  }

  protected setLighten(amount: number): void {
    const mode = this.layer().highpass?.mode;
    this.edit.emit({ highpass: { ...filterFromAmount(amount, LIGHTEN), mode } });
  }

  protected modeOf(filter: 'lowpass' | 'highpass'): FilterMode {
    return this.layer()[filter]?.mode ?? 'svf';
  }

  protected setMode(filter: 'lowpass' | 'highpass', mode: FilterMode): void {
    const cur = this.layer()[filter] ?? { on: true, freq: filter === 'lowpass' ? 4000 : 200 };
    this.edit.emit({ [filter]: { ...cur, mode } });
  }

  protected setDensity(value: number): void {
    const src = this.layer().source;
    if (src.kind !== 'noise') return;
    this.edit.emit({ source: { ...src, velvetDensity: Math.round(value) } });
  }
}
