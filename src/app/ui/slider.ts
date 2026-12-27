import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

let nextId = 0;

/** With a finger, distance to travel before knowing whether the slider is being dragged or the page scrolled. */
const DRAG_SLOP_PX = 8;

/**
 * Slider. `log` for frequencies (the slider moves by octaves, like the ear).
 * `offAt`: an end that means "off" (the filter is off all the way to the right or to the left), which avoids
 * a checkbox next to the slider.
 *
 * With a finger, touching down changes nothing: the value only moves if the finger slides horizontally.
 * Scrolling the page across a slider therefore no longer changes it. With a mouse, clicking and dragging work
 * as usual; with a keyboard or a screen reader, it is the native slider.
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
      /* The browser keeps vertical scrolling; horizontal drags are for the slider */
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
    /* The filled part, on the "active" side of the slider */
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
      /* The track handles the pointer (see down/move); the input remains for the keyboard and accessibility */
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
  /** Formatting of the displayed value. */
  readonly format = input<(v: number) => string>((v) => v.toFixed(2));
  /** End that means "off". */
  readonly offAt = input<'min' | 'max' | null>(null);
  readonly offLabel = input('aucun');
  /** The fill starts from the center (for a tilt, for example: negative or positive). */
  readonly centered = input(false);
  /** Without a header (label read by screen readers only), for the volume bar. */
  readonly compact = input(false);
  /** An explanatory sentence below the label. */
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
  /** Where the fill starts: from the "off" side, or from the center. */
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

  /** The current gesture: where it started, and whether it became a drag of the slider. */
  private gesture: { id: number; x: number; y: number; dragging: boolean } | null = null;

  protected down(e: PointerEvent): void {
    if (this.disabled() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
    // With a mouse there is no scrolling to worry about: follow right away
    if (e.pointerType === 'mouse') this.startDrag(e);
  }

  protected move(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || g.id !== e.pointerId) return;
    if (!g.dragging) {
      const dx = Math.abs(e.clientX - g.x);
      const dy = Math.abs(e.clientY - g.y);
      if (dy > DRAG_SLOP_PX && dy >= dx) {
        // A scroll: not meant for the slider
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
      // The finger can leave the track without letting go of the slider
      track.setPointerCapture(e.pointerId);
    } catch {
      // Pointer already released: follow this movement anyway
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
