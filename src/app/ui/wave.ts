import { ChangeDetectionStrategy, Component, effect, ElementRef, input, viewChild } from '@angular/core';
import { canvasLoop, cssVar } from './plot';

export interface WavePlot {
  /** Courbe continue, t en secondes sur [0, duration]. */
  curve?: (t: number) => number;
  /** Échantillons (t, valeur) dessinés en points, avec le signal reconstruit en marches. */
  samples?: { t: number; v: number }[];
  duration: number;
  /** Amplitude maximale représentée. */
  range?: number;
}

/** Tracé calculé d'une onde (pas lu dans le moteur) : net et immobile, pour expliquer. */
@Component({
  selector: 'b-wave',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" [attr.aria-label]="label()"></canvas>`,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 100%; }
  `,
  host: { '[style.height.px]': 'height()' },
})
export class Wave {
  readonly plot = input.required<WavePlot>();
  readonly height = input(110);
  /** 'ink' : la couleur du texte. */
  readonly color = input('ink');
  readonly label = input('Forme d\'onde');

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly loop = canvasLoop(this.canvas, (ctx, w, h, styles) => this.draw(ctx, w, h, styles));

  constructor() {
    effect(() => {
      this.plot();
      this.color();
      this.loop.redraw();
    });
  }

  private draw(ctx: CanvasRenderingContext2D, w: number, h: number, styles: CSSStyleDeclaration): void {
    const plot = this.plot();
    const range = plot.range ?? 1.05;
    const yOf = (v: number) => h / 2 - (v / range) * (h / 2 - 3);
    const xOf = (t: number) => (t / plot.duration) * w;
    const color = this.color() === 'ink' ? cssVar(styles, '--ink-2', '#777') : this.color();
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = cssVar(styles, '--line', '#333');
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2 + 0.5);
    ctx.lineTo(w, h / 2 + 0.5);
    ctx.stroke();

    if (plot.curve) {
      ctx.strokeStyle = plot.samples ? cssVar(styles, '--ink-3', '#666') : color;
      ctx.lineWidth = plot.samples ? 1 : 1.5;
      ctx.beginPath();
      const steps = Math.max(200, Math.round(w * 1.5));
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * plot.duration;
        const x = xOf(t);
        const y = yOf(plot.curve(t));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    if (plot.samples && plot.samples.length) {
      // Ce que l'ordinateur garde : des marches entre les relevés
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      plot.samples.forEach((s, i) => {
        const x = xOf(s.t);
        const next = i + 1 < plot.samples!.length ? xOf(plot.samples![i + 1].t) : w;
        if (i === 0) ctx.moveTo(x, yOf(s.v));
        else ctx.lineTo(x, yOf(s.v));
        ctx.lineTo(next, yOf(s.v));
      });
      ctx.stroke();
      ctx.fillStyle = color;
      const r = plot.samples.length > 80 ? 1.5 : 3;
      for (const s of plot.samples) {
        ctx.beginPath();
        ctx.arc(xOf(s.t), yOf(s.v), r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
