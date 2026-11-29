import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { slopeFromDecibels } from '../../../dsp/analysis';
import { LayerSpec, NoiseColor } from '../../../dsp/types';
import { AudioEngineService } from '../../core/audio-engine.service';
import { PlayerService } from '../../core/player.service';
import { COLORS, traceColor } from '../../core/sounds';
import { formatHz } from '../../core/ui.service';
import { Slider } from '../../ui/slider';
import { Spectrogram } from '../../ui/spectrogram';
import { Spectrum } from '../../ui/spectrum';
import { Wave, WavePlot } from '../../ui/wave';
import { DemoFrame, noiseLayer, useDemo } from './demo';
import { textToBitmap } from './font';

/**
 * L'anti-bruit : une copie du son, décalée. À 180°, elle annule l'original. Sur un bruit, un petit retard
 * suffit à ce que l'annulation ne marche plus que dans les graves.
 */
@Component({
  selector: 'b-demo-anc',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Slider, Wave, Spectrum],
  template: `
    <b-demo [playing]="demo.playing()" (toggle)="demo.toggle()" [caption]="caption()">
      <div class="modes" role="radiogroup" aria-label="Son à annuler">
        <button type="button" role="radio" [attr.aria-checked]="mode() === 'tone'" (click)="mode.set('tone')">Un son pur, 200&nbsp;Hz</button>
        <button type="button" role="radio" [attr.aria-checked]="mode() === 'noise'" (click)="mode.set('noise')">Un bruit rose</button>
      </div>
      @if (mode() === 'tone') {
        <b-wave [plot]="plot()" [height]="110" />
        <b-slider label="Déphasage de la copie" [(value)]="phase" [min]="0" [max]="180" [format]="deg" />
      } @else {
        <b-spectrum [height]="120" [color]="hue" />
        <b-slider label="Retard de l'anti-bruit" [(value)]="delay" [min]="0" [max]="1" [format]="ms" />
        <p class="quick">
          <button type="button" class="link" (click)="bypass.set(!bypass())">{{ bypass() ? "Remettre l'anti-bruit" : "Couper l'anti-bruit" }}</button>
        </p>
      }
    </b-demo>
  `,
  styles: `
    .modes { display: flex; flex-wrap: wrap; gap: 6px; }
    .modes button { padding: 6px 12px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface); font-size: 13px; color: var(--ink-2); }
    .modes button[aria-checked='true'] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
    .quick { margin: 0; font-size: 14px; }
  `,
})
export class AncDemo {
  protected readonly mode = signal<'tone' | 'noise'>('tone');
  protected readonly phase = signal(180);
  protected readonly delay = signal(0.1);
  protected readonly bypass = signal(false);
  protected readonly hue = COLORS.pink.hue;
  protected readonly deg = (v: number) => `${Math.round(v)}°`;
  protected readonly ms = (v: number) => `${v.toFixed(2).replace('.', ',')} ms`;

  private readonly layers = computed<LayerSpec[]>(() => {
    if (this.mode() === 'tone') {
      const f = 200;
      // Un déphasage de φ sur un son pur, c'est un retard de φ/360 période
      const delayMs = (this.phase() / 360) * (1000 / f);
      return [
        { id: 'a', source: { kind: 'tone', freq: f }, gain: 0.5 },
        { id: 'b', source: { kind: 'tone', freq: f }, gain: 0.5, delay: delayMs },
      ];
    }
    const base = noiseLayer('n', 'pink', { gain: 0.7, seed: 777 });
    return [base, { ...base, id: 'anti', invert: true, delay: this.delay(), muted: this.bypass() }];
  });
  protected readonly demo = useDemo('anti-bruit', () => (this.mode() === 'tone' ? 'son pur et sa copie' : 'rose et son anti-bruit'), this.layers);

  protected readonly plot = computed<WavePlot>(() => {
    const phi = (this.phase() * Math.PI) / 180;
    const f = 200;
    return {
      duration: 2 / f,
      range: 2.1,
      curve: (t) => Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * t - phi),
    };
  });

  protected readonly caption = computed(() => {
    if (this.mode() === 'tone') {
      const a = Math.abs(2 * Math.cos((this.phase() * Math.PI) / 360));
      if (this.phase() > 177) return 'La copie est inversée : les deux ondes s\'annulent, il ne reste rien.';
      if (this.phase() < 3) return 'La copie est en phase : l\'amplitude double.';
      return `Somme du son et de sa copie : ${Math.round(a * 50)} % de l'amplitude maximale.`;
    }
    if (this.bypass()) return 'Sans anti-bruit : le bruit rose tel quel.';
    const d = this.delay() / 1000;
    if (d < 0.00002) return 'Inversion parfaite : silence. Dans la vraie vie, le casque a toujours un léger retard.';
    const f = 1 / (6 * d);
    return `Avec ${this.ms(this.delay())} de retard, l'annulation tient sous ${formatHz(f)} environ. Plus haut, l'anti-bruit ajoute du bruit au lieu d'en retirer.`;
  });
}

/** Écrire un mot dans le spectrogramme. */
@Component({
  selector: 'b-demo-stego',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Spectrogram],
  template: `
    <b-demo
      [playing]="demo.playing()"
      (toggle)="demo.toggle()"
      caption="Chaque ligne de la police est une bande de fréquences entre 2 et 7 kHz. Le texte entre par la droite."
    >
      <label class="field">
        <span>Ton prénom</span>
        <input type="text" maxlength="14" [value]="text()" (input)="text.set($any($event.target).value)" autocomplete="off" />
      </label>
      <b-spectrogram [height]="170" scale="linear" [octaves]="false" [labels]="false" [maxFreq]="8000" [minFreq]="1000" />
    </b-demo>
  `,
  styles: `
    .field { display: flex; flex-direction: column; gap: 4px; font-size: 14px; color: var(--ink-2); }
    .field input {
      font-size: 18px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface);
      background: var(--bg); color: var(--ink); text-transform: uppercase; letter-spacing: 0.08em;
    }
  `,
})
export class StegoDemo {
  protected readonly text = signal('BRUINE');

  private readonly layers = computed<LayerSpec[]>(() => {
    const bitmap = textToBitmap(this.text());
    return [
      {
        id: 'msg',
        gain: 1,
        source: {
          kind: 'message',
          key: this.text().toUpperCase(),
          pixels: bitmap.pixels,
          rows: bitmap.rows,
          cols: bitmap.cols,
          columnMs: 130,
          fLow: 2000,
          fHigh: 7000,
        },
      },
    ];
  });
  protected readonly demo = useDemo('steganographie', () => `message caché, ${this.text().toLowerCase() || 'vide'}`, this.layers);
}

const TARGETS: { color: NoiseColor; slope: number }[] = [
  { color: 'violet', slope: 6 },
  { color: 'blue', slope: 3 },
  { color: 'white', slope: 0 },
  { color: 'pink', slope: -3 },
  { color: 'brown', slope: -6 },
];

/** Quelle est la couleur de ton frigo ? Le micro, analysé sur place. */
@Component({
  selector: 'b-demo-mic',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Spectrum],
  template: `
    <figure>
      <div class="bar">
        <button type="button" class="play" (click)="listening() ? stop() : start()">
          {{ listening() ? 'Arrêter le micro' : 'Écouter avec le micro' }}
        </button>
      </div>
      @if (error()) {
        <p class="error">{{ error() }}</p>
      }
      <b-spectrum [height]="130" [source]="analyser()" [color]="verdictHue()" [guide]="slope()" />
      @if (listening() && slope() !== null) {
        <p class="verdict">
          Pente mesurée : <span class="mono">{{ slopeText() }}</span> par octave.
          Ça ressemble à du <strong>{{ verdict() }}</strong>.
        </p>
      }
      <figcaption>
        Le son du micro est analysé sur le téléphone et n'est ni enregistré ni envoyé. Les micros de téléphone
        coupent souvent les graves : prends la mesure comme un ordre d'idée.
      </figcaption>
    </figure>
  `,
  styles: `
    figure { margin: 26px 0; padding: 14px 14px 16px; border-radius: 16px; background: var(--panel); }
    .bar { margin-bottom: 10px; }
    .play { height: 40px; padding: 0 16px; border-radius: 20px; background: var(--primary); color: var(--on-primary); font-size: 14px; font-weight: 600; }
    .verdict { margin: 12px 0 0; font-size: 15px; }
    .verdict strong { font-weight: 600; }
    .error { color: var(--danger); font-size: 14px; }
    figcaption { margin-top: 12px; font-size: 13px; line-height: 1.45; color: var(--ink-3); }
  `,
})
export class MicDemo {
  private readonly audio = inject(AudioEngineService);
  private readonly player = inject(PlayerService);
  protected readonly analyser = signal<AnalyserNode | null>(null);
  protected readonly listening = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly slope = signal<number | null>(null);
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly samples: number[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected readonly slopeText = computed(() => {
    const s = this.slope();
    return s === null ? '' : `${s > 0 ? '+' : ''}${s.toFixed(1).replace('.', ',')} dB`;
  });
  private readonly nearest = computed(() => {
    const s = this.slope() ?? 0;
    return TARGETS.reduce((best, t) => (Math.abs(t.slope - s) < Math.abs(best.slope - s) ? t : best));
  });
  protected readonly verdict = computed(() => `bruit ${COLORS[this.nearest().color].name}`);
  protected readonly verdictHue = computed(() => traceColor(this.nearest().color));

  protected async start(): Promise<void> {
    this.error.set(null);
    try {
      await this.audio.ensure();
      const ctx = this.audio.context!;
      if (ctx.state !== 'running') await ctx.resume();
      // On coupe le son de l'appli pour ne pas mesurer notre propre bruit
      this.player.pause();
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.source = ctx.createMediaStreamSource(this.stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 8192;
      analyser.smoothingTimeConstant = 0.9;
      this.source.connect(analyser);
      this.analyser.set(analyser);
      this.listening.set(true);
      const db = new Float32Array(analyser.frequencyBinCount);
      this.timer = setInterval(() => {
        analyser.getFloatFrequencyData(db);
        this.samples.push(slopeFromDecibels(db, ctx.sampleRate, 150, 8000));
        if (this.samples.length > 8) this.samples.shift();
        const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
        if (Number.isFinite(avg)) this.slope.set(avg);
      }, 400);
    } catch (err) {
      this.error.set(
        (err as Error)?.name === 'NotAllowedError'
          ? 'Le micro a été refusé. Tu peux l\'autoriser dans les réglages du téléphone.'
          : `Micro indisponible (${(err as Error)?.message ?? err}).`,
      );
      this.stop();
    }
  }

  protected stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.source?.disconnect();
    this.source = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.analyser.set(null);
    this.listening.set(false);
    this.samples.length = 0;
    this.slope.set(null);
  }
}
