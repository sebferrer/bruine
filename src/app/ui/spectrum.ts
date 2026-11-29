import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { AudioEngineService } from '../core/audio-engine.service';

/**
 * Spectre en direct de ce qui sort du moteur. Lissé par tiers d'octave et dans le temps : on veut
 * voir la pente d'un bruit, pas son agitation.
 */
@Component({
  selector: 'b-spectrum',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" [attr.aria-label]="label()"></canvas>`,
  styles: `
    :host {
      display: block;
      position: relative;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
  host: { '[style.height.px]': 'height()' },
})
export class Spectrum {
  readonly height = input(120);
  /** Couleur du tracé ; 'ink' prend la couleur du texte (pour le blanc, invisible en thème clair). */
  readonly color = input('ink');
  readonly scale = input<'log' | 'linear'>('log');
  /** Lignes des bandes d'octave de l'article (bande 0 = 31,25 Hz, jusqu'à la bande 9 = 16 kHz). */
  readonly octaves = input(false);
  /** Pente de référence à tracer, en dB/octave. */
  readonly guide = input<number | null>(null);
  readonly label = input('Spectre du son en cours');
  /** Analyseur à lire (par défaut, la sortie du moteur). */
  readonly source = input<AnalyserNode | null>(null);
  /** Texte affiché quand rien ne joue (vide : rien, le parent affiche déjà quelque chose). */
  readonly hint = input('Lance le son pour voir son spectre.');

  private readonly audio = inject(AudioEngineService);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private frame = 0;
  private raf = 0;
  private bins: Float32Array<ArrayBuffer> | null = null;
  private prefix: Float64Array | null = null;
  private curve: Float32Array | null = null;
  private top = Number.NaN;

  constructor() {
    afterNextRender(() => this.loop());
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.raf));
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    // 30 images par seconde suffisent, et la batterie en profite
    if (this.frame++ % 2 !== 0 || document.hidden) return;
    this.draw();
  };

  private draw(): void {
    const canvas = this.canvas().nativeElement;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (w === 0 || h === 0) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      this.curve = null;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const styles = getComputedStyle(canvas);
    const ink2 = styles.getPropertyValue('--ink-2').trim() || '#999';
    const ink3 = styles.getPropertyValue('--ink-3').trim() || '#777';
    const ink4 = styles.getPropertyValue('--ink-4').trim() || '#555';
    ctx.clearRect(0, 0, w, h);

    const analyser = this.source() ?? this.audio.analyser;
    const live = this.source() ? true : this.audio.running();
    const sr = analyser?.context.sampleRate ?? this.audio.sampleRate();
    const nyquist = sr / 2;
    const log = this.scale() === 'log';
    const fMin = 20;
    const fMax = Math.min(20000, nyquist);
    const xOf = (f: number) => (log ? (Math.log(f / fMin) / Math.log(fMax / fMin)) * w : (f / fMax) * w);
    // Zone du tracé au-dessus, repères de fréquence en dessous (jamais l'un sur l'autre)
    const ph = h - 18 * dpr;
    const font = styles.getPropertyValue('--text') || 'sans-serif';

    ctx.font = `${11 * dpr}px ${font}`;
    ctx.lineWidth = dpr;
    const marks: [number, string][] = this.octaves()
      ? Array.from({ length: 10 }, (_, k) => [31.25 * 2 ** k, String(k)] as [number, string])
      : log
        ? [
            [100, '100 Hz'],
            [1000, '1 kHz'],
            [10000, '10 kHz'],
          ]
        : [
            [5000, '5 kHz'],
            [10000, '10 kHz'],
            [15000, '15 kHz'],
          ];
    for (const [f, text] of marks) {
      const x = Math.round(xOf(f)) + 0.5;
      // Au repos, pas de grille : le texte d'attente ne doit pas être barré
      if (!analyser || !live) {
        ctx.fillStyle = ink3;
        const tw0 = ctx.measureText(text).width;
        ctx.fillText(text, Math.min(w - tw0 - 2 * dpr, Math.max(2 * dpr, x - tw0 / 2)), h - 4 * dpr);
        continue;
      }
      ctx.strokeStyle = ink4;
      ctx.beginPath();
      ctx.setLineDash([2 * dpr, 3 * dpr]);
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ph);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ink2;
      const tw = ctx.measureText(text).width;
      ctx.fillText(text, Math.min(w - tw - 2 * dpr, Math.max(2 * dpr, x - tw / 2)), h - 4 * dpr);
    }

    if (!analyser || !live) {
      const hint = this.hint();
      if (hint) {
        ctx.fillStyle = ink3;
        ctx.font = `${13 * dpr}px ${font}`;
        const tw = ctx.measureText(hint).width;
        ctx.fillText(hint, (w - tw) / 2, ph / 2 + 4 * dpr);
      }
      return;
    }
    const n = analyser.frequencyBinCount;
    if (!this.bins || this.bins.length !== n) {
      this.bins = new Float32Array(n);
      this.prefix = new Float64Array(n + 1);
    }
    analyser.getFloatFrequencyData(this.bins);
    const prefix = this.prefix!;
    for (let k = 0; k < n; k++) {
      const db = this.bins[k];
      prefix[k + 1] = prefix[k] + (Number.isFinite(db) ? Math.pow(10, db / 10) : 0);
    }
    const binHz = nyquist / n;
    const cols = Math.ceil(w / (2 * dpr));
    if (!this.curve || this.curve.length !== cols) this.curve = new Float32Array(cols).fill(-140);
    let peak = -200;
    for (let i = 0; i < cols; i++) {
      const u = (i + 0.5) / cols;
      const f = log ? fMin * Math.pow(fMax / fMin, u) : Math.max(fMin, u * fMax);
      const spread = log ? Math.pow(2, 1 / 6) : 1 + 600 / f;
      const k0 = Math.max(1, Math.floor(f / spread / binHz));
      const k1 = Math.min(n - 1, Math.max(k0, Math.ceil((f * spread) / binHz)));
      const p = (prefix[k1 + 1] - prefix[k0]) / (k1 - k0 + 1);
      const db = p > 0 ? 10 * Math.log10(p) : -140;
      this.curve[i] += (db - this.curve[i]) * 0.18;
      peak = Math.max(peak, this.curve[i]);
    }
    // Échelle verticale qui suit doucement le niveau : 60 dB de dynamique sous le maximum
    if (peak > -139) this.top = Number.isNaN(this.top) ? peak + 4 : this.top + (peak + 4 - this.top) * 0.05;
    if (Number.isNaN(this.top)) return;
    const range = 60;
    const yOf = (db: number) => Math.min(ph, Math.max(0, ((this.top - db) / range) * ph));

    const color = this.color() === 'ink' ? styles.getPropertyValue('--ink').trim() || '#ddd' : this.color();
    ctx.beginPath();
    ctx.moveTo(0, ph);
    for (let i = 0; i < cols; i++) ctx.lineTo(((i + 0.5) / cols) * w, yOf(this.curve[i]));
    ctx.lineTo(w, ph);
    ctx.closePath();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let i = 0; i < cols; i++) {
      const x = ((i + 0.5) / cols) * w;
      const y = yOf(this.curve[i]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 * dpr;
    ctx.stroke();

    const guide = this.guide();
    if (guide !== null && log) {
      // Droite de pente donnée, calée sur le niveau mesuré à 1 kHz
      const i1k = Math.round((Math.log(1000 / fMin) / Math.log(fMax / fMin)) * cols);
      const ref = this.curve[Math.min(cols - 1, Math.max(0, i1k))];
      ctx.beginPath();
      ctx.setLineDash([5 * dpr, 4 * dpr]);
      for (const f of [fMin, fMax]) {
        const db = ref + guide * Math.log2(f / 1000);
        const x = xOf(f);
        if (f === fMin) ctx.moveTo(x, yOf(db));
        else ctx.lineTo(x, yOf(db));
      }
      ctx.strokeStyle = ink2;
      ctx.lineWidth = dpr;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}
