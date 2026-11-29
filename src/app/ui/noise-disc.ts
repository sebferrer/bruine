import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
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

/**
 * Un cercle de bruit. Une couleur seule : un disque dont le grain suit la couleur du son.
 * Un mélange : des anneaux concentriques, un par couche, dont la surface suit le volume de la couche.
 * Pendant la lecture, le grain dérive doucement.
 */
@Component({
  selector: 'b-disc',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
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
    /* La nuit, les cercles ne doivent pas éblouir */
    :host-context([data-theme='dark']) {
      filter: brightness(0.82) saturate(0.9);
    }
    @keyframes drift {
      from { background-position: 0 0; }
      to { background-position: 128px 256px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .ring { animation: none; }
    }
  `,
})
export class NoiseDisc {
  readonly colors = input.required<TexturePart[]>();
  readonly size = input(120);
  readonly live = input(false);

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
