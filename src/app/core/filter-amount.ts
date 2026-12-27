import { FilterSpec } from '../../dsp/types';

/**
 * All filters are set in the same direction: nothing on the left, more effect towards the right. The slider
 * holds an "amount" from 0 to 1, converted here to a cutoff frequency.
 */
export interface FilterRange {
  /** Frequency when the effect is weak (start of the slider). */
  light: number;
  /** Frequency when the effect is strong (end of the slider). */
  strong: number;
}

/** Soften the highs: from 16 kHz (almost nothing) to 300 Hz (very muffled). */
export const SOFTEN: FilterRange = { light: 16000, strong: 300 };
/** Lighten the lows: from 20 Hz (almost nothing) to 2 kHz (very thin). */
export const LIGHTEN: FilterRange = { light: 20, strong: 2000 };

/** Below this amount, the filter is off (the slider shows "none"). */
export const OFF_BELOW = 0.015;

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

export function filterIsOff(amount: number): boolean {
  return amount <= OFF_BELOW;
}
