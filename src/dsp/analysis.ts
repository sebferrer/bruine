import { Fft } from './fft';

/**
 * Measurement tools: averaged spectrum (Welch's method), slope in dB/octave, K-weighted loudness.
 * Used by the engine tests and by the "what color is your fridge?" demo.
 */

/** Averaged power spectral density, Hann window, half overlap. */
export function welch(signal: ArrayLike<number>, size = 4096): Float64Array {
  const fft = new Fft(size);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const win = new Float64Array(size);
  let winPower = 0;
  for (let i = 0; i < size; i++) {
    win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
    winPower += win[i] * win[i];
  }
  const psd = new Float64Array(size / 2 + 1);
  let count = 0;
  for (let start = 0; start + size <= signal.length; start += size / 2) {
    for (let i = 0; i < size; i++) {
      re[i] = signal[start + i] * win[i];
      im[i] = 0;
    }
    fft.transform(re, im);
    for (let k = 0; k <= size / 2; k++) psd[k] += (re[k] * re[k] + im[k] * im[k]) / winPower;
    count++;
  }
  for (let k = 0; k < psd.length; k++) psd[k] /= Math.max(1, count);
  return psd;
}

/**
 * Slope of the spectrum in dB/octave: linear regression of the dB against log2(f) between fMin and fMax.
 * `psd[k]` is the frequency k·sampleRate/(2·(psd.length - 1)).
 */
export function spectralSlope(psd: ArrayLike<number>, sampleRate: number, fMin = 50, fMax = 10000): number {
  const binHz = sampleRate / (2 * (psd.length - 1));
  // Points grouped by 1/6 of an octave, so that the highs do not weigh too much (they have more bins)
  const xs: number[] = [];
  const ys: number[] = [];
  for (let lo = fMin; lo < fMax; lo *= Math.pow(2, 1 / 6)) {
    const hi = Math.min(fMax, lo * Math.pow(2, 1 / 6));
    const k0 = Math.max(1, Math.ceil(lo / binHz));
    const k1 = Math.min(psd.length - 1, Math.floor(hi / binHz));
    if (k1 < k0) continue;
    let sum = 0;
    for (let k = k0; k <= k1; k++) sum += psd[k];
    const mean = sum / (k1 - k0 + 1);
    if (mean <= 0) continue;
    xs.push(Math.log2(Math.sqrt(lo * hi)));
    ys.push(10 * Math.log10(mean));
  }
  return linearRegression(xs, ys).slope;
}

export function linearRegression(xs: number[], ys: number[]): { slope: number; intercept: number } {
  const n = xs.length;
  if (n < 2) return { slope: 0, intercept: ys[0] ?? 0 };
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i];
    sy += ys[i];
  }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) * (xs[i] - mx);
  }
  const slope = den === 0 ? 0 : num / den;
  return { slope, intercept: my - slope * mx };
}

/**
 * Loudness (LKFS) of one channel according to ITU-R BS.1770, without time gating (the noise is stationary).
 * K-weighting coefficients given for 48 kHz.
 */
export function kWeightedLoudness(signal: ArrayLike<number>): number {
  const stages = [
    { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] },
    { b: [1.0, -2.0, 1.0], a: [-1.99004745483398, 0.99007225036621] },
  ];
  let x = Float64Array.from(signal);
  for (const { b, a } of stages) {
    const y = new Float64Array(x.length);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
      x2 = x1;
      x1 = x[i];
      y2 = y1;
      y1 = v;
      y[i] = v;
    }
    x = y;
  }
  let ms = 0;
  // Ignore the first half second (the filters settling)
  const start = Math.min(24000, Math.floor(x.length / 4));
  for (let i = start; i < x.length; i++) ms += x[i] * x[i];
  ms /= x.length - start;
  return -0.691 + 10 * Math.log10(ms);
}

export function rms(signal: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < signal.length; i++) s += signal[i] * signal[i];
  return Math.sqrt(s / signal.length);
}

export function peak(signal: ArrayLike<number>): number {
  let p = 0;
  for (let i = 0; i < signal.length; i++) p = Math.max(p, Math.abs(signal[i]));
  return p;
}

/** Slope estimated from a spectrum in dB per bin (format of AnalyserNode.getFloatFrequencyData). */
export function slopeFromDecibels(db: ArrayLike<number>, sampleRate: number, fMin = 100, fMax = 8000): number {
  const power = new Float64Array(db.length + 1);
  for (let k = 0; k < db.length; k++) power[k] = Math.pow(10, db[k] / 10);
  power[db.length] = power[db.length - 1];
  return spectralSlope(power, sampleRate, fMin, fMax);
}
