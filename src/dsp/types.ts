/** Description of a sound scene: serializable to JSON (saved settings, messages to the AudioWorklet, export). */

export type NoiseColor = 'white' | 'pink' | 'brown' | 'black' | 'green' | 'grey' | 'blue' | 'violet' | 'velvet';

/** Display order: from the warmest (low) to the coldest (high), with velvet apart. */
export const NOISE_COLORS: readonly NoiseColor[] = [
  'white',
  'pink',
  'brown',
  'black',
  'green',
  'grey',
  'blue',
  'violet',
  'velvet',
];

export interface NoiseSource {
  kind: 'noise';
  color: NoiseColor;
  variant: string;
  /** Voss-McCartney: mask of the active rows (bit j = row j). All of them by default. */
  vossMask?: number;
  /** Bounded walk: step size (0.02 in the article). */
  walkStep?: number;
  /** Velvet: number of impulses (or drops) per second (few: drops, many: a very soft hush). */
  velvetDensity?: number;
}

export interface ToneSource {
  kind: 'tone';
  freq: number;
}

export interface MessageSource {
  kind: 'message';
  /** Id of the content: a new message triggers a crossfade. */
  key: string;
  pixels: number[];
  rows: number;
  cols: number;
  columnMs: number;
  fLow: number;
  fHigh: number;
}

export type SourceSpec = NoiseSource | ToneSource | MessageSource;

/**
 * Slope of a filter. 'svf': 24 dB/octave (sharp, the default). 'svf12': 12 dB/octave (medium). 'onepole': 6
 * dB/octave, the one-pole filter from the article (gentle).
 */
export type FilterMode = 'svf' | 'svf12' | 'onepole';

export const FILTER_MODES: readonly FilterMode[] = ['svf', 'svf12', 'onepole'];

export interface FilterSpec {
  on: boolean;
  /** Cutoff frequency in Hz. */
  freq: number;
  mode?: FilterMode;
}

/** Former name, kept for settings that were already saved. */
export type LowpassSpec = FilterSpec;

export interface FilterChain {
  lowpass?: FilterSpec;
  highpass?: FilterSpec;
  /** Added slope, in dB/octave, around 1 kHz. */
  tilt?: number;
}

export interface LayerSpec extends FilterChain {
  id: string;
  source: SourceSpec;
  /** Linear gain, 1 = reference level. */
  gain: number;
  muted?: boolean;
  /** 0 = same noise in both ears, 1 = an independent noise per channel (default). */
  width?: number;
  /** Swell: the volume rises and falls slowly, at random (0 to 1). */
  swell?: number;
  /**
   * Layers of the same group: their swell follows the same curve (the gusts of a single wind make the lows
   * and the breath rise together). Without a group, each layer has its own swell.
   */
  swellGroup?: string;
  /** Sample and hold in Hz (0 = off). */
  hold?: number;
  /** Inverts the polarity (180° phase shift). */
  invert?: boolean;
  /** Delay in milliseconds (0 to 5), for the noise cancellation demo. */
  delay?: number;
  /** Fixed seed. Two layers with the same seed and the same variant produce the same noise. */
  seed?: number;
}

export interface MasterSpec extends FilterChain {
  gain: number;
}

export interface Scene {
  layers: LayerSpec[];
  master: MasterSpec;
}

export type EngineCommand =
  | { type: 'scene'; scene: Scene }
  | { type: 'play'; fadeMs?: number }
  | { type: 'pause'; fadeMs?: number }
  | { type: 'sleep'; seconds: number | null; fadeSeconds?: number };

export type EngineEvent =
  | { type: 'paused' }
  | { type: 'ended' }
  | { type: 'error'; message: string };

export function emptyScene(): Scene {
  return { layers: [], master: { gain: 1 } };
}
