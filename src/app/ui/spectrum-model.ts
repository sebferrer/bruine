import { shapes, SpectralShape } from '../../dsp/spectra';
import { FilterSpec, LayerSpec, NoiseColor } from '../../dsp/types';

/**
 * Model of the spectrum of each layer, used to color the measured spectrum: at each frequency, which share
 * belongs to which layer. Shape of the color, filters, tilt, volume, and the engine's calibration (at equal
 * settings, all colors have the same loudness). This is an approximation: the curve that is drawn remains the
 * real measurement.
 */

const SHAPES: Record<Exclude<NoiseColor, 'velvet' | 'grey'>, SpectralShape> = {
  white: shapes.white,
  pink: shapes.pink,
  brown: shapes.brown,
  black: shapes.black,
  green: shapes.green,
  blue: shapes.blue,
  violet: shapes.violet,
};

/** Power of the source alone, up to a constant factor. */
function sourcePower(layer: LayerSpec, f: number): number {
  const src = layer.source;
  if (src.kind !== 'noise') return 0;
  if (src.color === 'velvet') {
    // Drops: resonances between 500 Hz and 4 kHz; purr: between 90 and 700 Hz; impulses: a flat spectrum
    if (src.variant === 'purr') return 1 / ((1 + (90 / f) ** 2) * (1 + (f / 700) ** 2));
    return src.variant === 'drops' ? 1 / ((1 + (500 / f) ** 2) * (1 + (f / 4000) ** 2)) : 1;
  }
  const shape = src.color === 'grey' ? (src.variant === 'aweight' ? shapes.greyAWeighting : shapes.greyIso226) : SHAPES[src.color];
  const a = shape(f);
  return a * a;
}

function filterPower(spec: FilterSpec | undefined, f: number, high: boolean): number {
  if (!spec?.on) return 1;
  const order = spec.mode === 'onepole' ? 1 : spec.mode === 'svf12' ? 2 : 4;
  const r = (f / spec.freq) ** (2 * order);
  return high ? r / (1 + r) : 1 / (1 + r);
}

/** K-weighting (loudness), approximated: cut below 40 Hz and +4 dB in the highs. */
function kWeight(f: number): number {
  const hp = (f / 38) ** 4 / (1 + (f / 38) ** 4);
  const shelf = 1 + (10 ** 0.4 - 1) * ((f * f) / (f * f + 1500 * 1500));
  return hp * shelf;
}

const GRID = Array.from({ length: 240 }, (_, i) => 20 * 1000 ** (i / 239));

/** Calibration: each source brought to the same loudness, as in the engine. */
function loudnessNorm(layer: LayerSpec): number {
  let sum = 0;
  for (let i = 1; i < GRID.length; i++) {
    const f = GRID[i];
    sum += sourcePower(layer, f) * kWeight(f) * (f - GRID[i - 1]);
  }
  return sum > 0 ? 1 / sum : 0;
}

export function layerPower(layer: LayerSpec, f: number, norm: number): number {
  if (layer.muted || layer.source.kind !== 'noise') return 0;
  const tilt = 10 ** (((layer.tilt ?? 0) * Math.log2(f / 1000)) / 10);
  return (
    layer.gain * layer.gain * norm * sourcePower(layer, f) * filterPower(layer.lowpass, f, false) * filterPower(layer.highpass, f, true) * tilt
  );
}

/**
 * Share of each layer at the given frequencies: shares[k][i] for layer k at frequency i.
 * The shares at one frequency add up to 1 (or 0 if no layer has energy there).
 */
export function layerShares(layers: LayerSpec[], freqs: ArrayLike<number>): Float32Array[] {
  const norms = layers.map(loudnessNorm);
  const shares = layers.map(() => new Float32Array(freqs.length));
  for (let i = 0; i < freqs.length; i++) {
    let total = 0;
    for (let k = 0; k < layers.length; k++) {
      const p = layerPower(layers[k], freqs[i], norms[k]);
      shares[k][i] = p;
      total += p;
    }
    if (total > 0) for (let k = 0; k < layers.length; k++) shares[k][i] /= total;
  }
  return shares;
}
