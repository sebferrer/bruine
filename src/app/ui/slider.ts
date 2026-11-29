import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

let nextId = 0;

/**
 * Curseur. `log` pour les fréquences (le curseur avance par octaves, comme l'oreille).
 * `offAt` : une extrémité qui veut dire « désactivé » (le filtre est coupé tout à droite ou tout à gauche),
 * ce qui évite une case à cocher en plus du curseur.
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
    <div class="track" [style.--p]="percent()" [style.--from]="fromPercent()">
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
      cursor: pointer;
      touch-action: pan-y;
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
}
