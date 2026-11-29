import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { AudioEngineService } from '../core/audio-engine.service';
import { cssVar } from './plot';

/**
 * Spectrogramme qui défile : le temps vers la droite, les fréquences vers le haut, la puissance en
 * clarté. Échelle linéaire ou logarithmique, avec les bandes d'octave de l'article.
 */
@Component({
  selector: 'b-spectrogram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #paper class="paper"></canvas>
    <canvas #overlay class="overlay" role="img" aria-label="Spectrogramme du son en cours"></canvas>
    @if (!live()) {
      <p class="idle">Lance le son pour voir le spectrogramme.</p>
    }
  `,
  styles: `
    :host { display: block; position: relative; border-radius: 12px; overflow: hidden; background: var(--spectro-bg); }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    .idle { position: absolute; inset: 0; margin: 0; display: grid; place-items: center; font-size: 13px; color: rgba(255, 255, 255, 0.7); }
  `,
  host: { '[style.height.px]': 'height()' },
})
export class Spectrogram {
  readonly height = input(180);
  readonly scale = input<'log' | 'linear'>('log');
  readonly octaves = input(true);
  /** Analyseur à lire (par défaut, la sortie du moteur). */
  readonly source = input<AnalyserNode | null>(null);
  readonly maxFreq = input(20000);
  /** Bas de l'image en échelle linéaire (pour cadrer un message entre deux fréquences). */
  readonly minFreq = input(0);
  /** Repères de fréquence (désactivés quand ils gêneraient la lecture, comme pour un message caché). */
  readonly labels = input(true);

  private readonly audio = inject(AudioEngineService);
  protected readonly live = computed(() => !!this.source() || this.audio.running());
  private readonly paper = viewChild.required<ElementRef<HTMLCanvasElement>>('paper');
  private readonly overlay = viewChild.required<ElementRef<HTMLCanvasElement>>('overlay');
  private bins: Float32Array<ArrayBuffer> | null = null;
  private raf = 0;
  private frame = 0;
  private top = Number.NaN;
  private column: ImageData | null = null;
  private own: AnalyserNode | null = null;

  constructor() {
    afterNextRender(() => {
      this.drawOverlay();
      this.loop();
    });
    effect(() => {
      this.scale();
      this.octaves();
      this.maxFreq();
      this.minFreq();
      this.labels();
      queueMicrotask(() => {
        this.clear();
        this.drawOverlay();
      });
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.raf);
      if (this.own) this.audio.untap(this.own);
    });
  }

  private fMin(): number {
    return this.scale() === 'log' ? 25 : this.minFreq();
  }

  private yOf(f: number, h: number): number {
    const fMax = Math.min(this.maxFreq(), this.audio.sampleRate() / 2);
    if (this.scale() === 'log') return h - (Math.log(f / this.fMin()) / Math.log(fMax / this.fMin())) * h;
    return h - ((f - this.fMin()) / (fMax - this.fMin())) * h;
  }

  private size(el: HTMLCanvasElement): [number, number] {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(el.clientWidth * dpr);
    const h = Math.round(el.clientHeight * dpr);
    if (el.width !== w || el.height !== h) {
      el.width = w;
      el.height = h;
    }
    return [w, h];
  }

  private clear(): void {
    const el = this.paper().nativeElement;
    const [w, h] = this.size(el);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = cssVar(getComputedStyle(el), '--spectro-bg', '#0d0d14');
    ctx.fillRect(0, 0, w, h);
    this.column = null;
  }

  private drawOverlay(): void {
    const el = this.overlay().nativeElement;
    const [w, h] = this.size(el);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const styles = getComputedStyle(el);
    ctx.clearRect(0, 0, w, h);
    if (!this.labels()) return;
    ctx.font = `${10 * dpr}px ${cssVar(styles, '--text', 'sans-serif')}`;
    ctx.lineWidth = dpr;
    // Repères comme dans l'analyseur de spectre : les bandes d'octave de l'article en échelle log
    const octave = (f: number) => (f < 100 ? f.toFixed(2).replace('.', ',').replace(/,?0+$/, '') : f < 1000 ? `${f}` : `${f / 1000}k`);
    const marks: [number, string][] = this.octaves()
      ? Array.from({ length: 10 }, (_, k) => [31.25 * 2 ** k, `${k}`] as [number, string])
      : this.scale() === 'log'
        ? [62.5, 250, 1000, 4000, 16000].map((f) => [f, octave(f)] as [number, string])
        : [2000, 4000, 6000, 8000, 10000, 12000, 14000, 16000, 18000, 20000].map((f) => [f, `${f / 1000}k`] as [number, string]);
    for (const [f, label] of marks) {
      const y = Math.round(this.yOf(f, h)) + 0.5;
      if (y < 8 * dpr || y > h - 4 * dpr) continue;
      if (this.octaves()) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.setLineDash([3 * dpr, 4 * dpr]);
        ctx.beginPath();
        ctx.moveTo(18 * dpr, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText(label, 5 * dpr, y + 3.5 * dpr);
    }
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden || this.frame++ % 2 !== 0) return;
    if (!this.source() && !this.own) this.own = this.audio.tap(2048, 0.25);
    const analyser = this.source() ?? this.own;
    const running = this.source() ? true : this.audio.running();
    if (!analyser || !running) return;
    this.step(analyser);
  };

  private step(analyser: AnalyserNode): void {
    const el = this.paper().nativeElement;
    const [w, h] = this.size(el);
    const ctx = el.getContext('2d');
    if (!ctx || w === 0) return;
    const n = analyser.frequencyBinCount;
    if (!this.bins || this.bins.length !== n) this.bins = new Float32Array(n);
    analyser.getFloatFrequencyData(this.bins);
    const sr = analyser.context.sampleRate;
    const binHz = sr / 2 / n;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const step = Math.max(1, Math.round(2 * dpr));
    // On décale l'image vers la gauche, puis on peint la nouvelle colonne à droite
    ctx.drawImage(el, -step, 0);
    if (!this.column || this.column.height !== h || this.column.width !== step) {
      this.column = ctx.createImageData(step, h);
    }
    let peak = -200;
    const data = this.column.data;
    const log = this.scale() === 'log';
    const fMax = Math.min(this.maxFreq(), sr / 2);
    for (let y = 0; y < h; y++) {
      const u = 1 - (y + 0.5) / h;
      const lo = this.fMin();
      const f0 = log ? lo * Math.pow(fMax / lo, u - 0.5 / h) : lo + (u - 0.5 / h) * (fMax - lo);
      const f1 = log ? lo * Math.pow(fMax / lo, u + 0.5 / h) : lo + (u + 0.5 / h) * (fMax - lo);
      const k0 = Math.max(1, Math.floor(f0 / binHz));
      const k1 = Math.min(n - 1, Math.max(k0, Math.ceil(f1 / binHz)));
      let p = 0;
      for (let k = k0; k <= k1; k++) p += Math.pow(10, this.bins[k] / 10);
      const db = 10 * Math.log10(p / (k1 - k0 + 1) + 1e-30);
      peak = Math.max(peak, db);
      const ref = Number.isNaN(this.top) ? -60 : this.top;
      const t = Math.min(1, Math.max(0, (db - (ref - 64)) / 64));
      const c = Math.round(t * 255) * 3;
      for (let x = 0; x < step; x++) {
        const i = (y * step + x) * 4;
        data[i] = COLOR_MAP[c];
        data[i + 1] = COLOR_MAP[c + 1];
        data[i + 2] = COLOR_MAP[c + 2];
        data[i + 3] = 255;
      }
    }
    // L'échelle suit le niveau : calée d'un coup au début, puis doucement
    if (peak > -150) this.top = Number.isNaN(this.top) ? peak : this.top + (peak - this.top) * 0.08;
    ctx.putImageData(this.column, w - step, 0);
  }
}

/**
 * Palette de l'analyseur de spectre (../spectrum-analyser) : du noir au jaune en passant par le violet,
 * le rouge et l'orange. Le silence est noir, le plus fort est jaune.
 */
const COLOR_MAP = (() => {
  const stops = [
    [0, 0, 0],
    [75, 0, 159],
    [104, 0, 251],
    [131, 0, 255],
    [155, 18, 157],
    [175, 37, 0],
    [191, 59, 0],
    [206, 88, 0],
    [223, 132, 0],
    [240, 188, 0],
    [255, 252, 0],
  ];
  const map = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const pct = (i / 255) * 10;
    const k = Math.min(Math.floor(pct), 9);
    const f = pct - k;
    for (let j = 0; j < 3; j++) map[i * 3 + j] = Math.round(stops[k][j] + (stops[k + 1][j] - stops[k][j]) * f);
  }
  return map;
})();
