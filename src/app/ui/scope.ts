import { ChangeDetectionStrategy, Component, ElementRef, inject, input, viewChild } from '@angular/core';
import { AudioEngineService } from '../core/audio-engine.service';
import { canvasLoop, cssVar } from './plot';

/** Oscillogramme : la forme d'onde qui sort du moteur, en direct. */
@Component({
  selector: 'b-scope',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" aria-label="Forme d'onde du son en cours"></canvas>`,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 100%; }
  `,
  host: { '[style.height.px]': 'height()' },
})
export class Scope {
  readonly height = input(90);
  /** 'ink' : la couleur du texte. */
  readonly color = input('ink');
  /** Durée affichée, en millisecondes. */
  readonly window = input(20);

  private readonly audio = inject(AudioEngineService);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private data: Float32Array<ArrayBuffer> | null = null;

  constructor() {
    canvasLoop(this.canvas, (ctx, w, h, styles) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = cssVar(styles, '--line', '#333');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2 + 0.5);
      ctx.lineTo(w, h / 2 + 0.5);
      ctx.stroke();
      const analyser = this.audio.analyser;
      if (!analyser || !this.audio.running()) {
        const hint = 'Lance le son pour voir sa forme.';
        ctx.font = `13px ${cssVar(styles, '--text', 'sans-serif')}`;
        ctx.fillStyle = cssVar(styles, '--ink-3', '#777');
        ctx.fillText(hint, (w - ctx.measureText(hint).width) / 2, h / 2 - 8);
        return;
      }
      if (!this.data || this.data.length !== analyser.fftSize) this.data = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(this.data);
      const count = Math.min(this.data.length, Math.round((this.window() / 1000) * this.audio.sampleRate()));
      // Calage sur un passage par zéro montant, pour que les sons périodiques ne défilent pas
      let start = 0;
      for (let i = 1; i < this.data.length - count; i++) {
        if (this.data[i - 1] < 0 && this.data[i] >= 0) {
          start = i;
          break;
        }
      }
      let peak = 0.05;
      for (let i = start; i < start + count; i++) peak = Math.max(peak, Math.abs(this.data[i]));
      const scale = (h / 2 - 4) / peak;
      ctx.strokeStyle = this.color() === 'ink' ? cssVar(styles, '--ink-2', '#777') : this.color();
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const x = (i / (count - 1)) * w;
        const y = h / 2 - this.data[start + i] * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }, { continuous: true });
  }
}
