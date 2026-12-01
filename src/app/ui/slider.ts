import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

let nextId = 0;

/** Au doigt, distance à parcourir avant de savoir si c'est un glissement du curseur ou un défilement. */
const DRAG_SLOP_PX = 8;

/**
 * Curseur. `log` pour les fréquences (le curseur avance par octaves, comme l'oreille).
 * `offAt` : une extrémité qui veut dire « désactivé » (le filtre est coupé tout à droite ou tout à gauche),
 * ce qui évite une case à cocher en plus du curseur.
 *
 * Au doigt, poser le doigt ne change rien : la valeur ne bouge que si le doigt glisse à l'horizontale.
 * Faire défiler la page en passant sur un curseur ne le dérègle donc plus. À la souris, cliquer et tirer
 * marche comme d'habitude ; au clavier et aux lecteurs d'écran, c'est le curseur natif.
 */
@Component({
  selector: 'b-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (compact()) {
      <label class="visually-hidden" [attr.for]="id">{{ label() }}</label>
    } @else {
      <div class="head">
        <label [attr.for]="id">{{ label() }}</label>
        <output [attr.for]="id" [class.off]="isOff()">{{ display() }}</output>
      </div>
    }
    @if (help()) {
      <p class="help">{{ help() }}</p>
    }
    <div
      class="track"
      [style.--p]="percent()"
      [style.--from]="fromPercent()"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="up($event)"
      (lostpointercapture)="up($event)"
    >
      <input
        type="range"
        [id]="id"
        min="0"
        max="1000"
        step="1"
        [value]="position()"
        [disabled]="disabled()"
        [attr.aria-valuetext]="display()"
        (input)="onInput($event)"
      />
    </div>
  `,
  host: { '[class.disabled]': 'disabled()', '[class.compact]': 'compact()' },
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    label {
      font-size: 15px;
      color: var(--ink);
    }
    output {
      font-size: 14px;
      color: var(--ink-2);
      font-variant-numeric: tabular-nums;
    }
    output.off {
      color: var(--ink-3);
    }
    .help {
      margin: 1px 0 0;
      font-size: 13px;
      line-height: 1.4;
      color: var(--ink-3);
    }
    :host(.compact) .track {
      height: 36px;
    }
    :host(.compact) .track::before,
    :host(.compact) .track::after {
      top: 15px;
    }
    :host(.compact) input::-webkit-slider-thumb {
      margin-top: 7px;
    }
    .track {
      position: relative;
      height: 40px;
      cursor: pointer;
      /* Le navigateur garde le défilement vertical ; les glissements horizontaux sont pour le curseur */
      touch-action: pan-y;
    }
    :host(.disabled) .track {
      cursor: default;
    }
    .track::before,
    .track::after {
      content: '';
      position: absolute;
      top: 17px;
      height: 6px;
      border-radius: 3px;
      pointer-events: none;
    }
    .track::before {
      left: 0;
      right: 0;
      background: var(--track);
    }
    /* La partie remplie, du côté « actif » du curseur */
    .track::after {
      left: calc(min(var(--from), var(--p)) * 1%);
      width: calc(max(var(--p) - var(--from), var(--from) - var(--p)) * 1%);
      background: var(--fill, var(--ink));
    }
    input {
      position: absolute;
      inset: 0 -11px;
      width: calc(100% + 22px);
      height: 100%;
      margin: 0;
      background: transparent;
      appearance: none;
      -webkit-appearance: none;
      /* Le pointeur est géré par la piste (voir down/move) ; l'input reste pour le clavier et l'accessibilité */
      pointer-events: none;
      z-index: 1;
    }
    input::-webkit-slider-runnable-track {
      height: 40px;
      background: transparent;
    }
    input::-moz-range-track {
      height: 40px;
      background: transparent;
    }
    input::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 22px;
      height: 22px;
      margin-top: 9px;
      border-radius: 50%;
      background: #ffffff;
      border: 1px solid rgb(0 0 0 / 0.14);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.22);
    }
    input::-moz-range-thumb {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #ffffff;
      border: 1px solid rgb(0 0 0 / 0.14);
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.22);
    }
    input:focus-visible {
      outline: 2px solid var(--ink-2);
      outline-offset: 2px;
    }
    :host(.disabled) {
      opacity: 0.4;
    }
  `,
})
export class Slider {
  readonly label = input.required<string>();
  readonly value = model.required<number>();
  readonly min = input(0);
  readonly max = input(1);
  readonly log = input(false);
  readonly disabled = input(false);
  /** Mise en forme de la valeur affichée. */
  readonly format = input<(v: number) => string>((v) => v.toFixed(2));
  /** Extrémité qui signifie « désactivé ». */
  readonly offAt = input<'min' | 'max' | null>(null);
  readonly offLabel = input('aucun');
  /** Le remplissage part du centre (pour une pente, par exemple : négative ou positive). */
  readonly centered = input(false);
  /** Sans en-tête (libellé lu par les lecteurs d'écran seulement), pour la barre de volume. */
  readonly compact = input(false);
  /** Une phrase d'explication sous le libellé. */
  readonly help = input('');

  protected readonly id = `b-slider-${nextId++}`;

  protected readonly position = computed(() => Math.round(this.toUnit(this.value()) * 1000));
  protected readonly percent = computed(() => (this.position() / 10).toFixed(1));
  protected readonly isOff = computed(() => {
    const off = this.offAt();
    if (off === 'max') return this.position() >= 985;
    if (off === 'min') return this.position() <= 15;
    return false;
  });
  /** D'où part le remplissage : du côté « désactivé », ou du centre. */
  protected readonly fromPercent = computed(() => {
    if (this.centered()) return '50';
    return this.offAt() === 'max' ? '100' : '0';
  });
  protected readonly display = computed(() => (this.isOff() ? this.offLabel() : this.format()(this.value())));

  private toUnit(v: number): number {
    const min = this.min();
    const max = this.max();
    const x = this.log() ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
    return Math.min(1, Math.max(0, x));
  }

  private fromUnit(u: number): number {
    const min = this.min();
    const max = this.max();
    return this.log() ? min * Math.pow(max / min, u) : min + (max - min) * u;
  }

  protected onInput(e: Event): void {
    const u = Number((e.target as HTMLInputElement).value) / 1000;
    this.value.set(this.fromUnit(u));
  }

  /** Le geste en cours : où il a commencé, et s'il est devenu un glissement du curseur. */
  private gesture: { id: number; x: number; y: number; dragging: boolean } | null = null;

  protected down(e: PointerEvent): void {
    if (this.disabled() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
    // À la souris, pas de défilement à craindre : on suit tout de suite
    if (e.pointerType === 'mouse') this.startDrag(e);
  }

  protected move(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) return;
    if (!g.dragging) {
      const dx = Math.abs(e.clientX - g.x);
      const dy = Math.abs(e.clientY - g.y);
      if (dy > DRAG_SLOP_PX && dy >= dx) {
        // Un défilement : le curseur n'y est pour rien
        this.gesture = null;
        return;
      }
      if (dx <= DRAG_SLOP_PX) return;
      this.startDrag(e);
    }
    this.follow(e);
  }

  protected up(e: PointerEvent): void {
    if (this.gesture?.id === e.pointerId) this.gesture = null;
  }

  private startDrag(e: PointerEvent): void {
    const track = e.currentTarget as HTMLElement;
    this.gesture!.dragging = true;
    try {
      // Le doigt peut sortir de la piste sans lâcher le curseur
      track.setPointerCapture(e.pointerId);
    } catch {
      // Pointeur déjà relâché : on suit quand même ce mouvement
    }
    this.follow(e);
  }

  private follow(e: PointerEvent): void {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (rect.width <= 0) return;
    const u = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    this.value.set(this.fromUnit(Math.round(u * 1000) / 1000));
  }
}
