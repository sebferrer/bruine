import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { COLORS } from '../core/sounds';

/**
 * Petites illustrations au trait pour les écrans vides. Même vocabulaire que l'appli : des cercles
 * de couleur de bruit, un trait fin à la couleur du texte.
 */
@Component({
  selector: 'b-illustration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 160 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      @switch (name()) {
        @case ('favorites') {
          <!-- Deux sons, et l'étoile qui les garde -->
          <circle cx="56" cy="60" r="25" [attr.fill]="hue.pink" fill-opacity="0.55" />
          <circle cx="101" cy="66" r="17" [attr.fill]="hue.brown" fill-opacity="0.5" />
          <path d="M121 13.5l3.9 7.9 8.7 1.3-6.3 6.1 1.5 8.7-7.8-4.1-7.8 4.1 1.5-8.7-6.3-6.1 8.7-1.3z" />
          <path d="M80 35c8-12 18-17 27-17" stroke-dasharray="1 5" />
        }
        @case ('mixes') {
          <!-- Un mélange : des couches l'une dans l'autre, comme les cercles des ambiances -->
          <circle cx="76" cy="54" r="35" [attr.fill]="hue.pink" fill-opacity="0.5" />
          <circle cx="76" cy="54" r="23" [attr.fill]="hue.white" />
          <circle cx="76" cy="54" r="13" [attr.fill]="hue.brown" fill-opacity="0.6" />
          <circle cx="119" cy="22" r="11" />
          <path d="M119 17v10M114 22h10" />
        }
        @case ('studio') {
          <!-- Des couches qu'on règle -->
          <path d="M28 30h104M28 52h104M28 74h104" stroke-opacity="0.45" />
          <circle cx="64" cy="30" r="8" [attr.fill]="hue.pink" />
          <circle cx="104" cy="52" r="8" [attr.fill]="hue.brown" />
          <circle cx="48" cy="74" r="8" [attr.fill]="hue.blue" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      width: 160px;
      height: 100px;
      color: var(--ink-3);
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
  `,
})
export class Illustration {
  readonly name = input.required<'favorites' | 'mixes' | 'studio'>();
  protected readonly hue = {
    pink: COLORS.pink.hue,
    brown: COLORS.brown.hue,
    white: COLORS.white.hue,
    blue: COLORS.blue.hue,
  };
}
