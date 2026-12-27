import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input } from '@angular/core';
import { LevelService } from '../core/level.service';
import { traceColor } from '../core/sounds';
import { NoiseColor } from '../../dsp/types';
import { TexturePart, textureUrl } from './texture';

const SPEED: Record<NoiseColor, number> = {
  black: 110,
  brown: 90,
  pink: 60,
  green: 56,
  grey: 50,
  white: 40,
  velvet: 36,
  blue: 32,
  violet: 26,
};

interface Ring {
  /** Diameter as a % of the circle. */
  size: number;
  image: string;
  speed: number;
}

/** Radius of the halo, in a square of 100 that extends 10% beyond the circle on each side. */
const HALO_R = 46;

/** A circle whose radius undulates: k waves around it, with amplitude amp. */
function wavePath(k: number, amp: number, n = 120): string {
  let d = '';
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI;
    const r = HALO_R + amp * Math.sin(k * t);
    d += `${i ? 'L' : 'M'}${(50 + r * Math.cos(t)).toFixed(2)} ${(50 + r * Math.sin(t)).toFixed(2)}`;
  }
  return `${d}Z`;
}

/** Two waves whose amplitude swells and falls (SVG morphing), one finer than the other. */
const WAVE_A = { from: wavePath(7, 1), values: [wavePath(7, 1), wavePath(7, 2.8), wavePath(7, 1)].join(';') };
const WAVE_B = { from: wavePath(5, 2.2), values: [wavePath(5, 2.2), wavePath(5, 0.7), wavePath(5, 2.2)].join(';') };

/**
 * A noise circle. A single color: a disc whose grain follows the color of the sound.
 * A mix: concentric rings, one per layer, whose area follows the volume of the layer.
 * During playback, the grain drifts slowly and the circle follows the level of the sound. With `halo`, a
 * wave-shaped ring in the color of the sound turns slowly around it, swells and pulses; when paused, only a
 * thin, discreet circle remains.
 */
@Component({
  selector: 'b-disc',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (halo()) {
      <svg class="halo" [class.on]="live()" viewBox="0 0 100 100" aria-hidden="true" [style.color]="haloColor()">
        @if (live() && !reducedMotion) {
          <g class="spin a">
            <path [attr.d]="waveA.from">
              <animate
                attributeName="d"
                [attr.values]="waveA.values"
                dur="6s"
                repeatCount="indefinite"
                calcMode="spline"
                keyTimes="0;0.5;1"
                keySplines="0.45 0 0.55 1;0.45 0 0.55 1"
              />
            </path>
          </g>
          <g class="spin b">
            <path [attr.d]="waveB.from">
              <animate
                attributeName="d"
                [attr.values]="waveB.values"
                dur="9s"
                repeatCount="indefinite"
                calcMode="spline"
                keyTimes="0;0.5;1"
                keySplines="0.45 0 0.55 1;0.45 0 0.55 1"
              />
            </path>
          </g>
        } @else {
          <circle cx="50" cy="50" [attr.r]="haloR" />
        }
      </svg>
    }
    @for (ring of rings(); track $index) {
      <span
        class="ring"
        [style.width.%]="ring.size"
        [style.height.%]="ring.size"
        [style.background-image]="ring.image"
        [style.animation-duration.s]="ring.speed"
      ></span>
    }
  `,
  host: {
    '[class.live]': 'live()',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    'aria-hidden': 'true',
  },
  styles: `
    :host {
      display: block;
      position: relative;
      border-radius: 50%;
      flex: none;
      transform: translateZ(0);
    }
    .ring {
      position: absolute;
      left: 50%;
      top: 50%;
      translate: -50% -50%;
      border-radius: 50%;
      background-size: 128px 128px;
      background-repeat: repeat;
      box-shadow: inset 0 0 0 1px var(--disc-edge);
      animation: drift linear infinite;
      animation-play-state: paused;
    }
    :host(.live) .ring {
      animation-play-state: running;
    }
    /* The playing circle follows the real level of the sound (LevelService) */
    :host(.live) {
      scale: calc(1 + var(--pulse, 0) * 0.035);
      transition: scale 0.2s linear;
    }
    /* At night, the circles must not dazzle */
    :host-context([data-theme='dark']) {
      filter: brightness(0.82) saturate(0.9);
    }
    .halo {
      position: absolute;
      inset: -10%;
      width: 120%;
      height: 120%;
      overflow: visible;
      pointer-events: none;
      fill: none;
      stroke: currentColor;
    }
    .halo path,
    .halo circle {
      vector-effect: non-scaling-stroke;
    }
    /* Paused: a thin, discreet circle, to say "this is the one" */
    .halo:not(.on) circle {
      stroke: var(--line-strong);
      stroke-width: 1.5;
    }
    .halo.on {
      scale: calc(1 + var(--pulse, 0) * 0.05);
      transition: scale 0.2s linear;
    }
    .a path {
      stroke-width: 1.8;
      opacity: 0.85;
    }
    .b path {
      stroke-width: 1.2;
      opacity: 0.45;
    }
    .spin {
      transform-box: view-box;
      transform-origin: 50% 50%;
    }
    .a {
      animation: turn 48s linear infinite;
    }
    .b {
      animation: turn 70s linear infinite reverse;
    }
    @keyframes turn {
      to { transform: rotate(360deg); }
    }
    @keyframes drift {
      from { background-position: 0 0; }
      to { background-position: 128px 256px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .ring,
      .spin { animation: none; }
    }
  `,
})
export class NoiseDisc {
  readonly colors = input.required<TexturePart[]>();
  readonly size = input(120);
  readonly live = input(false);
  /** Ring around the circle: a wave during playback, a thin circle when paused. */
  readonly halo = input(false);

  protected readonly waveA = WAVE_A;
  protected readonly waveB = WAVE_B;
  protected readonly haloR = HALO_R;
  protected readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** The color of the loudest layer; white and black get a soft grey. */
  protected readonly haloColor = computed(() => {
    const parts = this.colors();
    if (!parts.length) return 'var(--ink-3)';
    const main = parts.reduce((a, b) => (b.weight > a.weight ? b : a));
    const color = traceColor(main.color);
    return color === 'ink' ? 'var(--ink-3)' : color;
  });

  constructor() {
    const level = inject(LevelService);
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect(() => (this.live() ? level.watch(host) : level.unwatch(host)));
    inject(DestroyRef).onDestroy(() => level.unwatch(host));
  }

  protected readonly rings = computed<Ring[]>(() => {
    const parts = this.colors();
    if (parts.length === 0) return [{ size: 100, image: `url(${textureUrl([])})`, speed: 50 }];
    const total = parts.reduce((s, p) => s + p.weight, 0) || 1;
    // The first layer on the outside; each ring covers an area proportional to its volume
    let remaining = 1;
    return parts.map((p) => {
      const ring: Ring = {
        size: Math.sqrt(remaining) * 100,
        image: `url(${textureUrl([{ ...p, weight: 1 }])})`,
        speed: SPEED[p.color],
      };
      remaining = Math.max(0.1, remaining - Math.max(0.12, p.weight / total));
      return ring;
    });
  });
}
