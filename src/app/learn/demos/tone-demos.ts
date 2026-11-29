import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LayerSpec } from '../../../dsp/types';
import { AudioEngineService } from '../../core/audio-engine.service';
import { formatHz, formatPercent } from '../../core/ui.service';
import { Slider } from '../../ui/slider';
import { Wave, WavePlot } from '../../ui/wave';
import { DemoFrame, useDemo } from './demo';

/** Un son pur : une seule sinusoïde, sa fréquence et son amplitude. */
@Component({
  selector: 'b-demo-tone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Slider, Wave],
  template: `
    <b-demo
      [playing]="demo.playing()"
      (toggle)="demo.toggle()"
      caption="10 millisecondes de son. Monte la fréquence : les vagues se resserrent et le son devient aigu."
    >
      <b-wave [plot]="plot()" [height]="110" />
      <b-slider label="Fréquence" [(value)]="freq" [min]="40" [max]="12000" [log]="true" [format]="hz" />
      <b-slider label="Amplitude" [(value)]="amp" [min]="0" [max]="1" [format]="percent" />
      <p class="presets">
        <button type="button" class="link" (click)="freq.set(440)">Le la, 440&nbsp;Hz</button>
        <button type="button" class="link" (click)="freq.set(1315)">Un acouphène, 1&#8239;315&nbsp;Hz</button>
      </p>
    </b-demo>
  `,
  styles: `.presets { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; font-size: 14px; }`,
})
export class ToneDemo {
  protected readonly freq = signal(440);
  protected readonly amp = signal(0.7);
  protected readonly hz = formatHz;
  protected readonly percent = formatPercent;

  private readonly layers = computed<LayerSpec[]>(() => [
    { id: 'tone', source: { kind: 'tone', freq: this.freq() }, gain: this.amp() },
  ]);
  protected readonly demo = useDemo('son', () => `son pur, ${formatHz(this.freq())}`, this.layers);

  protected readonly plot = computed<WavePlot>(() => {
    const f = this.freq();
    const a = this.amp();
    return { duration: 0.01, curve: (t) => a * Math.sin(2 * Math.PI * f * t) };
  });
}

/** Échantillonner : des relevés réguliers, et ce qui se passe au-delà de la moitié du rythme. */
@Component({
  selector: 'b-demo-sampling',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Slider, Wave],
  template: `
    <b-demo [playing]="demo.playing()" (toggle)="demo.toggle()" [caption]="caption()">
      <b-wave [plot]="plot()" [height]="120" />
      <p class="legend">Relevés par seconde</p>
      <div class="rates" role="radiogroup" aria-label="Relevés par seconde">
        @for (r of rates; track r) {
          <button type="button" role="radio" [attr.aria-checked]="rate() === r" (click)="rate.set(r)">
            <span class="mono">{{ rateLabel(r) }}</span>
          </button>
        }
      </div>
      <b-slider label="Fréquence du son" [(value)]="freq" [min]="100" [max]="15000" [log]="true" [format]="hz" />
    </b-demo>
  `,
  styles: `
    .legend { margin: 0 0 -6px; font-size: 13px; color: var(--ink-3); }
    .rates { display: flex; gap: 6px; }
    .rates button {
      flex: 1; padding: 8px 0; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface);
      font-size: 13px; color: var(--ink-2);
    }
    .rates button[aria-checked='true'] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
  `,
})
export class SamplingDemo {
  protected readonly rates = [8000, 16000, 44100];
  protected readonly rate = signal(8000);
  protected readonly freq = signal(1000);
  protected readonly hz = formatHz;
  private readonly audio = inject(AudioEngineService);

  private readonly layers = computed<LayerSpec[]>(() => [
    {
      id: 'sampled',
      source: { kind: 'tone', freq: this.freq() },
      gain: 0.6,
      hold: this.rate() >= this.audio.sampleRate() ? 0 : this.rate(),
    },
  ]);
  protected readonly demo = useDemo('echantillonnage', () => `son pur, ${formatHz(this.freq())}`, this.layers);

  protected rateLabel(r: number): string {
    return r === 44100 ? '44\u202F100' : `${r / 1000}\u202F000`;
  }

  protected readonly alias = computed(() => {
    const f = this.freq();
    const r = this.rate();
    return Math.abs(f - r * Math.round(f / r));
  });

  protected readonly caption = computed(() => {
    const f = this.freq();
    const r = this.rate();
    if (f <= r / 2) {
      return `${Math.round(r / f * 10) / 10} relevés par période : assez pour retrouver le son, puisque ${formatHz(f)} reste sous la moitié de ${formatHz(r)}.`;
    }
    return `Au-delà de ${formatHz(r / 2)}, les relevés ne suffisent plus : ils dessinent un autre son, plus grave, vers ${formatHz(this.alias())}. C'est le repliement.`;
  });

  protected readonly plot = computed<WavePlot>(() => {
    const f = this.freq();
    const r = this.rate();
    const duration = Math.min(3 / f, 0.004);
    const samples: { t: number; v: number }[] = [];
    for (let t = 0; t <= duration; t += 1 / r) samples.push({ t, v: Math.sin(2 * Math.PI * f * t) });
    return { duration, curve: (t) => Math.sin(2 * Math.PI * f * t), samples };
  });
}

/** Fourier : un son se décompose en sinusoïdes, et une somme de sinusoïdes fait un son plus riche. */
@Component({
  selector: 'b-demo-fourier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Wave],
  template: `
    <b-demo
      [playing]="demo.playing()"
      (toggle)="demo.toggle()"
      caption="Chaque harmonique est une sinusoïde à 2, 3 ou 4 fois la fréquence de base. Leur somme change la forme de l'onde, et le timbre du son."
    >
      <b-wave [plot]="plot()" [height]="110" />
      <svg class="bars" viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">
        @for (h of harmonics; track h) {
          <rect
            [attr.x]="(h - 1) * 50 + 18"
            [attr.y]="64 - (on()[h - 1] ? 60 / h : 0) - 2"
            width="14"
            [attr.height]="(on()[h - 1] ? 60 / h : 0) + 2"
            rx="2"
          />
        }
      </svg>
      <div class="toggles" role="group" aria-label="Harmoniques">
        @for (h of harmonics; track h) {
          <button type="button" [attr.aria-pressed]="on()[h - 1]" (click)="flip(h - 1)">
            <span class="mono">{{ base * h }}</span><span class="u">Hz</span>
          </button>
        }
      </div>
    </b-demo>
  `,
  styles: `
    .bars { width: 100%; height: 64px; display: block; }
    .bars rect { fill: var(--ink); }
    .toggles { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; }
    .toggles button {
      display: flex; flex-direction: column; align-items: center; padding: 6px 0;
      border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface); font-size: 13px; color: var(--ink-3);
    }
    .toggles button[aria-pressed='true'] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
    .u { font-size: 11px; }
  `,
})
export class FourierDemo {
  protected readonly base = 220;
  protected readonly harmonics = [1, 2, 3, 4, 5, 6];
  protected readonly on = signal([true, false, true, false, false, false]);

  private readonly layers = computed<LayerSpec[]>(() =>
    this.harmonics.map((h) => ({
      id: `h${h}`,
      source: { kind: 'tone' as const, freq: this.base * h },
      gain: this.on()[h - 1] ? 0.5 / h : 0,
    })),
  );
  protected readonly demo = useDemo('fourier', 'somme de sinusoïdes', this.layers);

  protected flip(i: number): void {
    this.on.update((list) => list.map((v, k) => (k === i ? !v : v)));
  }

  protected readonly plot = computed<WavePlot>(() => {
    const on = this.on();
    const total = on.reduce((s, v, k) => s + (v ? 1 / (k + 1) : 0), 0) || 1;
    return {
      duration: 2 / this.base,
      curve: (t) => on.reduce((s, v, k) => s + (v ? Math.sin(2 * Math.PI * this.base * (k + 1) * t) / (k + 1) : 0), 0) / total,
    };
  });
}
