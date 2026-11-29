import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { LayerSpec, NoiseColor } from '../../dsp/types';
import { amountFromFilter, describeLighten, describeSoften, filterFromAmount, LIGHTEN, SOFTEN } from '../core/filter-amount';
import { COLORS, layerColors, VARIANTS } from '../core/sounds';
import { formatDb, formatPercent } from '../core/ui.service';
import { Icon } from '../ui/icon';
import { NoiseDisc } from '../ui/noise-disc';
import { Slider } from '../ui/slider';

/** Une couche de l'atelier : sa couleur, son volume, ses filtres. La couleur se choisit dans une feuille. */
@Component({
  selector: 'b-layer-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoiseDisc, Slider, Icon],
  templateUrl: './layer-editor.html',
  styleUrl: './layer-editor.css',
  host: { '[class.muted]': 'layer().muted' },
})
export class LayerEditor {
  readonly layer = input.required<LayerSpec>();
  readonly index = input(0);
  readonly live = input(false);
  readonly change = output<Partial<LayerSpec>>();
  readonly remove = output<void>();
  /** Ouvrir la feuille « couleur et façon ». */
  readonly pick = output<void>();

  protected readonly open = signal(false);
  protected readonly colorInfo = COLORS;
  protected readonly lightenRange = LIGHTEN;
  protected readonly fromAmount = filterFromAmount;
  protected readonly describeSoften = describeSoften;
  protected readonly describeLighten = describeLighten;

  protected readonly color = computed<NoiseColor>(() => {
    const src = this.layer().source;
    return src.kind === 'noise' ? src.color : 'grey';
  });
  protected readonly variant = computed(() => {
    const src = this.layer().source;
    const id = src.kind === 'noise' ? src.variant : '';
    const list = VARIANTS[this.color()];
    return list.find((v) => v.id === id) ?? list[0];
  });
  /** Le cercle tient compte des filtres, comme sur l'écran Écouter. */
  protected readonly disc = computed(() => layerColors([{ ...this.layer(), muted: false }]));
  /** Remplissage des curseurs : la couleur de la couche, sauf le blanc et le gris, trop pâles. */
  protected readonly fill = computed(() => {
    const c = this.color();
    return c === 'white' || c === 'grey' ? 'var(--ink)' : COLORS[c].hue;
  });
  protected readonly soften = computed(() => amountFromFilter(this.layer().lowpass, SOFTEN));
  protected readonly lighten = computed(() => amountFromFilter(this.layer().highpass, LIGHTEN));

  /** Résumé des effets actifs, affiché quand le panneau est replié. */
  protected readonly summary = computed(() => {
    const l = this.layer();
    const parts: string[] = [];
    if (l.lowpass?.on) parts.push('aigus adoucis');
    if (l.highpass?.on) parts.push('graves allégés');
    if (l.tilt) parts.push(l.tilt < 0 ? 'plus grave' : 'plus aigu');
    if ((l.width ?? 1) < 0.99) parts.push(`largeur ${formatPercent(l.width ?? 1)}`);
    if (l.swell) parts.push('houle');
    return parts.join(', ');
  });

  protected readonly Math = Math;
  protected readonly percent = formatPercent;
  protected readonly db = (v: number) => (Math.abs(v) < 0.05 ? 'neutre' : formatDb(v));

  protected setSoften(amount: number): void {
    const mode = this.layer().lowpass?.mode;
    this.change.emit({ lowpass: { ...filterFromAmount(amount, SOFTEN), mode } });
  }

  protected setMode(mode: 'svf' | 'onepole'): void {
    const cur = this.layer().lowpass ?? { on: true, freq: 4000 };
    this.change.emit({ lowpass: { ...cur, mode } });
  }
}
