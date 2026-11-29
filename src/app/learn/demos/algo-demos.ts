import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { BoundedWalk, LeakyBrown, VOSS_ROWS, VossMcCartney } from '../../../dsp/generators';
import { Rng } from '../../../dsp/rng';
import { LayerSpec } from '../../../dsp/types';
import { findVariant } from '../../../dsp/catalog';
import { COLORS } from '../../core/sounds';
import { canvasLoop, cssVar } from '../../ui/plot';
import { Slider } from '../../ui/slider';
import { Spectrum } from '../../ui/spectrum';
import { DemoFrame, noiseLayer, useDemo } from './demo';

const ALL_ROWS = (1 << VOSS_ROWS) - 1;

/**
 * Voss-McCartney au ralenti : les 16 rangées, chacune deux fois plus lente que la précédente.
 * L'animation utilise le même générateur que le son (src/dsp), simplement avancé quelques pas par seconde.
 */
@Component({
  selector: 'b-demo-voss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Spectrum],
  template: `
    <b-demo
      [playing]="demo.playing()"
      (toggle)="demo.toggle()"
      [sendable]="true"
      (send)="demo.send('Voss-McCartney')"
      caption="Touche une rangée pour la couper. Sans les rangées lentes, les graves disparaissent."
    >
      <ol class="rows">
        @for (r of rows; track r) {
          <li>
            <button type="button" [class.off]="!isOn(r)" (click)="flip(r)" [attr.aria-pressed]="isOn(r)">
              <span class="label mono">{{ r }}</span>
              <span class="track"><span class="value" [style.left.%]="50 + values()[r] * 48" [class.fresh]="fresh()[r]"></span></span>
              <span class="every">{{ every(r) }}</span>
            </button>
          </li>
        }
      </ol>
      <div class="sum">
        <span class="label">somme</span>
        <span class="track"><span class="value big" [style.left.%]="50 + sum() * 48"></span></span>
      </div>
      <b-spectrum [height]="100" [color]="hue" [guide]="-3" />
      <p class="quick">
        <button type="button" class="link" (click)="preset('all')">Toutes</button>
        <button type="button" class="link" (click)="preset('fast')">Les 8 rapides</button>
        <button type="button" class="link" (click)="preset('slow')">La 0 et les 8 lentes</button>
      </p>
    </b-demo>
  `,
  styles: `
    .rows { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    .rows button, .sum { display: grid; grid-template-columns: 26px 1fr 92px; align-items: center; gap: 8px; width: 100%; height: 19px; }
    .label { font-size: 11px; color: var(--ink-3); text-align: right; }
    .every { font-size: 11px; color: var(--ink-3); text-align: left; white-space: nowrap; }
    .track { position: relative; height: 100%; }
    .track::before { content: ''; position: absolute; left: 50%; top: 3px; bottom: 3px; width: 1px; background: var(--line); }
    .value { position: absolute; top: 4px; width: 9px; height: 11px; margin-left: -4px; border-radius: 3px; background: var(--ink-2); transition: left 0.08s; }
    .value.fresh { background: var(--ink); }
    .off .value { opacity: 0.12; }
    .off .label, .off .every { text-decoration: line-through; opacity: 0.5; }
    .sum { margin-top: 6px; height: 26px; }
    .sum .value.big { height: 18px; top: 4px; background: #d49b9c; }
    .quick { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; font-size: 13px; }
  `,
})
export class VossDemo {
  protected readonly rows = Array.from({ length: VOSS_ROWS }, (_, i) => i);
  protected readonly all = ALL_ROWS;
  protected readonly mask = signal(ALL_ROWS);
  protected readonly hue = COLORS.pink.hue;
  protected readonly values = signal<number[]>(new Array(VOSS_ROWS).fill(0));
  protected readonly fresh = signal<boolean[]>(new Array(VOSS_ROWS).fill(false));
  protected readonly sum = signal(0);

  private readonly gen = new VossMcCartney(new Rng(2026));
  private readonly buf = new Float32Array(1);
  private readonly snapshot = new Float64Array(VOSS_ROWS);

  private readonly layers = computed<LayerSpec[]>(() => [
    noiseLayer('voss', 'pink', {}, 'voss'),
  ].map((l) => ({ ...l, source: { ...l.source, vossMask: this.mask() } as LayerSpec['source'] })));
  protected readonly demo = useDemo('voss', 'rose, Voss-McCartney', this.layers);

  constructor() {
    const id = setInterval(() => this.tick(), 110);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  private tick(): void {
    const before = Float64Array.from(this.snapshot);
    this.gen.setMask(this.mask());
    this.gen.fill(this.buf, 1);
    this.gen.peekRows(this.snapshot);
    this.values.set(Array.from(this.snapshot));
    this.fresh.set(Array.from(this.snapshot, (v, i) => v !== before[i]));
    this.sum.set(Math.max(-1, Math.min(1, this.buf[0] * 2)));
  }

  protected flip(r: number): void {
    this.mask.update((m) => m ^ (1 << r));
  }

  protected isOn(r: number): boolean {
    return (this.mask() & (1 << r)) !== 0;
  }

  protected preset(which: 'all' | 'fast' | 'slow'): void {
    this.mask.set(which === 'all' ? ALL_ROWS : which === 'fast' ? 0x00ff : 0xff01);
  }

  protected every(r: number): string {
    if (r === 0) return 'à chaque fois';
    const n = 2 ** r;
    return `tous les ${n.toLocaleString('fr-FR').replace(/\s/g, '\u202F')}`;
  }
}

/**
 * La marche aléatoire du bruit brun : chaque échantillon part du précédent. Bornée, elle colle aux bords.
 */
@Component({
  selector: 'b-demo-walk',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DemoFrame, Slider],
  template: `
    <b-demo
      [playing]="demo.playing()"
      (toggle)="demo.toggle()"
      [sendable]="true"
      (send)="demo.send(mode() === 'walk' ? 'marche bornée' : 'brun')"
      [caption]="caption()"
    >
      <canvas #canvas class="trace" role="img" aria-label="Une seconde de marche aléatoire"></canvas>
      <div class="modes" role="radiogroup" aria-label="Méthode">
        <button type="button" role="radio" [attr.aria-checked]="mode() === 'walk'" (click)="mode.set('walk')">Marche bornée (l'article)</button>
        <button type="button" role="radio" [attr.aria-checked]="mode() === 'leaky'" (click)="mode.set('leaky')">Intégrateur à fuite</button>
      </div>
      @if (mode() === 'walk') {
        <b-slider label="Taille du pas" [(value)]="step" [min]="0.002" [max]="0.08" [log]="true" [format]="fmt" />
      }
    </b-demo>
  `,
  styles: `
    .trace { display: block; width: 100%; height: 120px; }
    .modes { display: flex; flex-wrap: wrap; gap: 6px; }
    .modes button { padding: 6px 12px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface); font-size: 13px; color: var(--ink-2); }
    .modes button[aria-checked='true'] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
  `,
})
export class WalkDemo {
  protected readonly mode = signal<'walk' | 'leaky'>('walk');
  protected readonly step = signal(0.02);
  protected readonly fmt = (v: number) => v.toFixed(3).replace('.', ',');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  private readonly walk = new BoundedWalk(new Rng(9));
  private readonly leaky = new LeakyBrown(new Rng(9), 48000);
  private readonly leakyNorm = findVariant('brown', 'leaky').norm / findVariant('brown', 'walk').norm;
  private readonly history = new Float32Array(48000);
  private readonly chunk = new Float32Array(1600);
  private stuck = 0;

  private readonly layers = computed<LayerSpec[]>(() => [
    this.mode() === 'walk'
      ? noiseLayer('walk', 'brown', {}, 'walk')
      : noiseLayer('leaky', 'brown', {}, 'leaky'),
  ].map((l) => (l.source.kind === 'noise' && l.source.variant === 'walk' ? { ...l, source: { ...l.source, walkStep: this.step() } } : l)));
  protected readonly demo = useDemo('marche', () => (this.mode() === 'walk' ? 'brun, marche bornée' : 'brun, intégrateur à fuite'), this.layers);

  protected readonly stuckShare = signal(0);
  protected readonly caption = computed(() =>
    this.mode() === 'walk'
      ? `Une seconde de son. Le pas vaut ${this.fmt(this.step())} : ${Math.round(this.stuckShare() * 100)} % du temps, la marche est collée à une borne.`
      : 'L\'intégrateur à fuite revient doucement vers le centre et ne touche jamais les bornes.',
  );

  constructor() {
    canvasLoop(this.canvas, (ctx, w, h, styles) => this.draw(ctx, w, h, styles), { continuous: true });
  }

  private advance(): void {
    const n = this.chunk.length;
    const leaky = this.mode() === 'leaky';
    if (leaky) {
      this.leaky.fill(this.chunk, n);
      for (let i = 0; i < n; i++) this.chunk[i] *= this.leakyNorm * 1.6;
    } else {
      this.walk.step = this.step();
      this.walk.fill(this.chunk, n);
    }
    this.history.copyWithin(0, n);
    this.history.set(this.chunk, this.history.length - n);
    let stuck = 0;
    for (let i = 0; i < this.history.length; i += 8) if (Math.abs(this.history[i]) >= 0.999) stuck++;
    this.stuck = stuck / (this.history.length / 8);
    if (Math.abs(this.stuck - this.stuckShare()) > 0.02) this.stuckShare.set(this.stuck);
  }

  private draw(ctx: CanvasRenderingContext2D, w: number, h: number, styles: CSSStyleDeclaration): void {
    if (this.demo.playing() || this.history[this.history.length - 1] === 0) this.advance();
    ctx.clearRect(0, 0, w, h);
    const pad = 8;
    const yOf = (v: number) => pad + ((1 - v) / 2) * (h - 2 * pad);
    ctx.strokeStyle = cssVar(styles, '--ink-3', '#666');
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    for (const v of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(0, yOf(v) + 0.5);
      ctx.lineTo(w, yOf(v) + 0.5);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.brown.hue;
    const per = this.history.length / w;
    for (let x = 0; x < w; x++) {
      let lo = 1;
      let hi = -1;
      const start = Math.floor(x * per);
      const end = Math.floor((x + 1) * per);
      for (let i = start; i < end; i++) {
        const v = Math.max(-1, Math.min(1, this.history[i]));
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      ctx.fillRect(x, yOf(hi), 1, Math.max(1, yOf(lo) - yOf(hi)));
    }
  }
}
