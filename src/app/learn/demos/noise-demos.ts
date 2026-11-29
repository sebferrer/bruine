import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { onePoleCutoff } from '../../../dsp/filters';
import { LayerSpec, NoiseColor } from '../../../dsp/types';
import { AudioEngineService } from '../../core/audio-engine.service';
import { COLORS, traceColor } from '../../core/sounds';
import { formatHz } from '../../core/ui.service';
import { NoiseDisc } from '../../ui/noise-disc';
import { Scope } from '../../ui/scope';
import { Slider } from '../../ui/slider';
import { Spectrogram } from '../../ui/spectrogram';
import { Spectrum } from '../../ui/spectrum';
import { DemoFrame, noiseLayer, useDemo } from './demo';

const SLOPES: Record<NoiseColor, number | null> = { white: 0, pink: -3, brown: -6, blue: 3, violet: 6, grey: null };

/** Choisir une couleur, l'entendre, voir son spectre (et sa forme d'onde). */
@Component({
  selector: 'b-demo-noise',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Spectrum, Scope, NoiseDisc],
  template: `
    <b-demo [playing]="demo.playing()" (toggle)="demo.toggle()" [caption]="caption()" [sendable]="true" (send)="demo.send(info().name)">
      @if (colors().length > 1) {
      <div class="choice" role="radiogroup" aria-label="Couleur">
        @for (c of colors(); track c) {
          <button type="button" role="radio" [attr.aria-checked]="color() === c" (click)="picked.set(c)">
            <b-disc [colors]="[{ color: c, weight: 1 }]" [size]="22" />
            {{ colorInfo[c].name }}
          </button>
        }
      </div>
      }
      @if (wave()) {
        <b-scope [height]="70" [color]="trace()" [window]="15" />
      }
      <b-spectrum [height]="120" [color]="trace()" [scale]="scale()" [guide]="scale() === 'log' ? guide() : null" [octaves]="octaves()" />
      @if (scaleToggle()) {
        <div class="scale" role="radiogroup" aria-label="Échelle des fréquences">
          <button type="button" role="radio" [attr.aria-checked]="scale() === 'linear'" (click)="scaleChoice.set('linear')">Échelle linéaire</button>
          <button type="button" role="radio" [attr.aria-checked]="scale() === 'log'" (click)="scaleChoice.set('log')">Échelle en octaves</button>
        </div>
      }
    </b-demo>
  `,
  styles: `
    .choice { display: flex; flex-wrap: wrap; gap: 6px; }
    .choice button {
      display: inline-flex; align-items: center; gap: 8px; padding: 5px 12px 5px 5px;
      border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface); font-size: 14px; color: var(--ink-2);
    }
    .choice button[aria-checked='true'] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
    .scale { display: flex; gap: 16px; font-size: 13px; }
    .scale button { color: var(--ink-3); padding: 4px 0; }
    .scale button[aria-checked='true'] { color: var(--ink); text-decoration: underline; text-underline-offset: 4px; }
  `,
})
export class NoiseDemo {
  /** Couleurs proposées, dans l'ordre. */
  readonly colors = input<NoiseColor[]>(['white', 'pink']);
  readonly wave = input(false);
  readonly scaleToggle = input(false);
  readonly octaves = input(false);
  readonly startScale = input<'log' | 'linear'>('log');

  protected readonly colorInfo = COLORS;
  protected readonly picked = signal<NoiseColor | null>(null);
  protected readonly color = computed(() => this.picked() ?? this.colors()[0]);
  protected readonly scaleChoice = signal<'log' | 'linear' | null>(null);
  protected readonly scale = computed(() => this.scaleChoice() ?? this.startScale());

  protected readonly info = computed(() => COLORS[this.color()]);
  protected readonly trace = computed(() => traceColor(this.color()));
  protected readonly guide = computed(() => SLOPES[this.color()]);
  private readonly layers = computed<LayerSpec[]>(() => [noiseLayer(`n-${this.color()}`, this.color())]);
  protected readonly demo = useDemo('bruits', () => this.info().name, this.layers);

  protected readonly caption = computed(() => {
    const i = this.info();
    const base = `Bruit ${i.name}, ${i.image}, ${i.slope}.`;
    return this.scale() === 'log' && this.guide() !== null ? `${base} Le pointillé montre la pente attendue.` : base;
  });
}

/** Un spectrogramme en direct, en échelle linéaire ou en octaves. */
@Component({
  selector: 'b-demo-spectrogram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Spectrogram],
  template: `
    <b-demo
      [playing]="demo.playing()"
      (toggle)="demo.toggle()"
      caption="Le temps défile vers la gauche, les fréquences montent, la clarté donne la puissance. En échelle linéaire, toutes les octaves graves tiennent dans le bas."
    >
      <b-spectrogram [height]="190" [scale]="scale()" [octaves]="octaves()" />
      <div class="row" role="radiogroup" aria-label="Son">
        @for (s of sources; track s.id) {
          <button type="button" role="radio" [attr.aria-checked]="source() === s.id" (click)="source.set(s.id)">{{ s.name }}</button>
        }
      </div>
      <div class="row">
        <button type="button" [attr.aria-pressed]="scale() === 'log'" (click)="scale.set(scale() === 'log' ? 'linear' : 'log')">
          Échelle en octaves
        </button>
        <button type="button" [attr.aria-pressed]="octaves()" (click)="octaves.set(!octaves())">Bandes 0 à 9</button>
      </div>
    </b-demo>
  `,
  styles: `
    .row { display: flex; flex-wrap: wrap; gap: 6px; }
    .row button {
      padding: 6px 12px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface); font-size: 13px; color: var(--ink-2);
    }
    .row button[aria-checked='true'], .row button[aria-pressed='true'] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
  `,
})
export class SpectrogramDemo {
  protected readonly sources = [
    { id: 'white', name: 'blanc' },
    { id: 'pink', name: 'rose' },
    { id: 'chord', name: 'trois notes' },
  ];
  protected readonly source = signal('white');
  protected readonly scale = signal<'log' | 'linear'>('linear');
  protected readonly octaves = signal(false);

  private readonly layers = computed<LayerSpec[]>(() => {
    const s = this.source();
    if (s === 'chord') {
      return [261.6, 329.6, 392].map((f, i) => ({ id: `t${i}`, source: { kind: 'tone' as const, freq: f }, gain: 0.35 }));
    }
    return [noiseLayer(`s-${s}`, s as NoiseColor)];
  });
  protected readonly demo = useDemo('spectrogramme', () => this.sources.find((x) => x.id === this.source())!.name, this.layers);
}

/** Le passe-bas à un pôle de l'article : y = a·y + (1 - a)·x. */
@Component({
  selector: 'b-demo-onepole',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Slider, Spectrum],
  template: `
    <b-demo
      [playing]="demo.playing()"
      (toggle)="demo.toggle()"
      [sendable]="true"
      (send)="demo.send('rose adouci')"
      [caption]="caption()"
    >
      <p class="formula mono">y = {{ aText() }} × y + {{ bText() }} × x</p>
      <b-spectrum [height]="120" [color]="hue" [guide]="-3" />
      <b-slider label="a (douceur)" [(value)]="a" [min]="0" [max]="0.95" [format]="fmt" />
    </b-demo>
  `,
  styles: `.formula { margin: 0; font-size: 15px; color: var(--ink); }`,
})
export class OnePoleDemo {
  protected readonly a = signal(0.8);
  protected readonly hue = COLORS.pink.hue;
  private readonly audio = inject(AudioEngineService);
  protected readonly fmt = (v: number) => v.toFixed(2).replace('.', ',');
  protected readonly aText = computed(() => this.fmt(this.a()));
  protected readonly bText = computed(() => this.fmt(1 - this.a()));
  protected readonly cutoff = computed(() => onePoleCutoff(this.a(), this.audio.sampleRate()));

  private readonly layers = computed<LayerSpec[]>(() => [
    noiseLayer('voss-lp', 'pink', { lowpass: { on: this.a() > 0.005, freq: this.cutoff(), mode: 'onepole' } }, 'voss'),
  ]);
  protected readonly demo = useDemo('passe-bas', 'rose, passe-bas à un pôle', this.layers);

  protected readonly caption = computed(() => {
    const sr = this.audio.sampleRate();
    if (this.a() < 0.005) return 'Avec a = 0, la sortie recopie l\'entrée : aucun effet.';
    return `Coupure vers ${formatHz(this.cutoff())} à ${formatHz(sr)}. Au-dessus, le spectre plonge plus vite que la pente du rose (pointillé).`;
  });
}
