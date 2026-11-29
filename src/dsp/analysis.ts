import { Fft } from './fft';

/**
 * Outils de mesure : spectre moyenné (méthode de Welch), pente en dB/octave, sonie pondérée K.
 * Utilisés par les tests du moteur et par la démo « quelle est la couleur de ton frigo ? ».
 */

/** Densité spectrale de puissance moyennée, fenêtre de Hann, recouvrement de moitié. */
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
 * Pente du spectre en dB/octave : régression linéaire des dB en fonction de log2(f) entre fMin et fMax.
 * `psd[k]` correspond à la fréquence k·sampleRate/(2·(psd.length - 1)).
 */
export function spectralSlope(psd: ArrayLike<number>, sampleRate: number, fMin = 50, fMax = 10000): number {
  const binHz = sampleRate / (2 * (psd.length - 1));
  // Points regroupés par 1/6 d'octave, pour ne pas donner trop de poids aux aigus (plus de bins)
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
 * Sonie (LKFS) d'un canal selon l'UIT-R BS.1770, sans fenêtrage temporel (le bruit est stationnaire).
 * Coefficients de la pondération K donnés pour 48 kHz.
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
  // On ignore la première demi-seconde (mise en route des filtres)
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

/**
 * Pente estimée à partir d'un spectre en dB par bin (format de AnalyserNode.getFloatFrequencyData).
 */
export function slopeFromDecibels(db: ArrayLike<number>, sampleRate: number, fMin = 100, fMax = 8000): number {
  const power = new Float64Array(db.length + 1);
  for (let k = 0; k < db.length; k++) power[k] = Math.pow(10, db[k] / 10);
  power[db.length] = power[db.length - 1];
  return spectralSlope(power, sampleRate, fMin, fMax);
}
