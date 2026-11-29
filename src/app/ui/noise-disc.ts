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
  /** Diamètre en % du cercle. */
  size: number;
  image: string;
  speed: number;
}

/** Rayon du halo, dans un carré de 100 qui déborde du cercle de 10 % de chaque côté. */
const HALO_R = 46;

/** Un cercle dont le rayon ondule : k vagues sur le tour, d'amplitude amp. */
function wavePath(k: number, amp: number, n = 120): string {
  let d = '';
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI;
    const r = HALO_R + amp * Math.sin(k * t);
    d += `${i ? 'L' : 'M'}${(50 + r * Math.cos(t)).toFixed(2)} ${(50 + r * Math.sin(t)).toFixed(2)}`;
  }
  return `${d}Z`;
}

/** Deux vagues dont l'amplitude enfle et retombe (morphing SVG), l'une plus fine que l'autre. */
const WAVE_A = { from: wavePath(7, 1), values: [wavePath(7, 1), wavePath(7, 2.8), wavePath(7, 1)].join(';') };
const WAVE_B = { from: wavePath(5, 2.2), values: [wavePath(5, 2.2), wavePath(5, 0.7), wavePath(5, 2.2)].join(';') };

/**
 * Un cercle de bruit. Une couleur seule : un disque dont le grain suit la couleur du son.
 * Un mélange : des anneaux concentriques, un par couche, dont la surface suit le volume de la couche.
 * Pendant la lecture, le grain dérive doucement et le cercle suit le niveau du son. Avec `halo`, un
 * anneau en forme de vague, dans la couleur du son, tourne lentement autour, enfle et pulse ; en pause,
 * il ne reste qu'un fin cercle discret.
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
    /* Le cercle qui joue suit le niveau réel du son (LevelService) */
    :host(.live) {
      scale: calc(1 + var(--pulse, 0) * 0.035);
      transition: scale 0.2s linear;
    }
    /* La nuit, les cercles ne doivent pas éblouir */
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
    /* En pause : un fin cercle discret, pour dire « c'est celui-là » */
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
  /** Anneau autour du cercle : en vague pendant la lecture, un fin cercle en pause. */
  readonly halo = input(false);

  protected readonly waveA = WAVE_A;
  protected readonly waveB = WAVE_B;
  protected readonly haloR = HALO_R;
  protected readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** La couleur de la couche la plus forte ; le blanc et le noir prennent un gris doux. */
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
    // La première couche à l'extérieur ; chaque anneau occupe une surface proportionnelle à son volume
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
