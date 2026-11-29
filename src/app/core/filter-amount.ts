import { FilterSpec } from '../../dsp/types';
import { formatHz } from './ui.service';

/**
 * Les filtres se règlent tous dans le même sens : à gauche rien, vers la droite davantage d'effet.
 * Le curseur porte une « quantité » de 0 à 1, traduite ici en fréquence de coupure.
 */
export interface FilterRange {
  /** Fréquence quand l'effet est faible (début du curseur). */
  light: number;
  /** Fréquence quand l'effet est fort (fin du curseur). */
  strong: number;
}

/** Adoucir les aigus : de 16 kHz (presque rien) à 300 Hz (très sourd). */
export const SOFTEN: FilterRange = { light: 16000, strong: 300 };
/** Alléger les graves : de 20 Hz (presque rien) à 2 kHz (très léger). */
export const LIGHTEN: FilterRange = { light: 20, strong: 2000 };

const OFF_BELOW = 0.015;

export function freqFromAmount(amount: number, range: FilterRange): number {
  return range.light * Math.pow(range.strong / range.light, amount);
}

export function amountFromFilter(filter: FilterSpec | undefined, range: FilterRange): number {
  if (!filter?.on) return 0;
  const a = Math.log(filter.freq / range.light) / Math.log(range.strong / range.light);
  return Math.min(1, Math.max(OFF_BELOW + 0.001, a));
}

export function filterFromAmount(amount: number, range: FilterRange): FilterSpec {
  return { on: amount > OFF_BELOW, freq: freqFromAmount(Math.max(amount, OFF_BELOW), range) };
}

export function describeSoften(amount: number): string {
  return amount <= OFF_BELOW ? 'aucun' : `au-dessus de ${formatHz(freqFromAmount(amount, SOFTEN))}`;
}

export function describeLighten(amount: number): string {
  return amount <= OFF_BELOW ? 'aucun' : `sous ${formatHz(freqFromAmount(amount, LIGHTEN))}`;
}
