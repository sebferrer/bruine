/**
 * Filters. Each one keeps its state from one block to the next and only recomputes its coefficients when
 * asked to (at the pace of the settings steps, not on every sample).
 */

/**
 * State variable filter (SVF) with preserved topology (Andrew Simper, Cytomic): 12 dB/octave, stable even
 * while the cutoff frequency is swept.
 */
export class Svf {
  private ic1 = 0;
  private ic2 = 0;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private k = Math.SQRT2;
  private freq = -1;

  constructor(private readonly sampleRate: number, private readonly mode: 'lowpass' | 'highpass') {}

  setFrequency(freq: number, q = Math.SQRT1_2): void {
    const f = Math.min(Math.max(freq, 5), this.sampleRate * 0.49);
    if (f === this.freq) return;
    this.freq = f;
    const g = Math.tan((Math.PI * f) / this.sampleRate);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }

  process(buf: Float32Array, n: number, offset = 0): void {
    const { a1, a2, a3, k } = this;
    let { ic1, ic2 } = this;
    const high = this.mode === 'highpass';
    for (let i = offset; i < offset + n; i++) {
      const v0 = buf[i];
      const v3 = v0 - ic2;
      const v1 = a1 * ic1 + a2 * v3;
      const v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1;
      ic2 = 2 * v2 - ic2;
      buf[i] = high ? v0 - k * v1 - v2 : v2;
    }
    this.ic1 = ic1;
    this.ic2 = ic2;
  }

  reset(): void {
    this.ic1 = 0;
    this.ic2 = 0;
  }

  isFinite(): boolean {
    return Number.isFinite(this.ic1) && Number.isFinite(this.ic2);
  }
}

/**
 * One-pole low-pass from the article: y = a·y + (1 - a)·x.
 * The coefficient follows from the cutoff and the sample rate: a = e^(-2π·fc/fs).
 */
export class OnePoleLowpass {
  private y = 0;
  private a = 0;

  constructor(private readonly sampleRate: number) {}

  setFrequency(freq: number): void {
    this.a = onePoleCoefficient(freq, this.sampleRate);
  }

  setCoefficient(a: number): void {
    this.a = Math.min(Math.max(a, 0), 0.9999);
  }

  process(buf: Float32Array, n: number, offset = 0): void {
    const a = this.a;
    const b = 1 - a;
    let y = this.y;
    for (let i = offset; i < offset + n; i++) {
      y = a * y + b * buf[i];
      buf[i] = y;
    }
    this.y = y;
  }

  reset(): void {
    this.y = 0;
  }

  isFinite(): boolean {
    return Number.isFinite(this.y);
  }
}

/** One-pole high-pass (6 dB/octave): what the one-pole low-pass removes, that is x - lowpass(x). */
export class OnePoleHighpass {
  private y = 0;
  private a = 0;

  constructor(private readonly sampleRate: number) {}

  setFrequency(freq: number): void {
    this.a = onePoleCoefficient(freq, this.sampleRate);
  }

  process(buf: Float32Array, n: number, offset = 0): void {
    const a = this.a;
    const b = 1 - a;
    let y = this.y;
    for (let i = offset; i < offset + n; i++) {
      const x = buf[i];
      y = a * y + b * x;
      buf[i] = x - y;
    }
    this.y = y;
  }

  reset(): void {
    this.y = 0;
  }

  isFinite(): boolean {
    return Number.isFinite(this.y);
  }
}

export function onePoleCoefficient(freq: number, sampleRate: number): number {
  return Math.exp((-2 * Math.PI * freq) / sampleRate);
}

/** Cutoff frequency equivalent to a coefficient a. For a = 0.8 at 44.1 kHz: ≈ 1.57 kHz. */
export function onePoleCutoff(a: number, sampleRate: number): number {
  if (a <= 0) return sampleRate / 2;
  return (-Math.log(a) * sampleRate) / (2 * Math.PI);
}

/**
 * Adjustable slope ("tilt"): a cascade of first-order cells, one per octave, whose zero is shifted relative
 * to the pole. On average, this gives the requested slope in dB/octave over the whole audible range, with a
 * gain of 0 dB at 1 kHz.
 */
export class Tilt {
  private static readonly FIRST_POLE = 10;
  private readonly sections: number;
  private readonly cp: Float64Array;
  private readonly b0: Float64Array;
  private readonly b1: Float64Array;
  private readonly a1: Float64Array;
  private readonly x1: Float64Array;
  private readonly y1: Float64Array;
  private slope = 0;
  private norm = 1;
  private readonly poles: Float64Array;

  constructor(private readonly sampleRate: number) {
    const poles: number[] = [];
    for (let f = Tilt.FIRST_POLE; f < sampleRate * 0.45; f *= 2) poles.push(f);
    this.sections = poles.length;
    this.poles = Float64Array.from(poles);
    this.cp = Float64Array.from(poles.map((f) => 1 / Math.tan((Math.PI * f) / sampleRate)));
    this.b0 = new Float64Array(this.sections);
    this.b1 = new Float64Array(this.sections);
    this.a1 = new Float64Array(this.sections);
    this.x1 = new Float64Array(this.sections);
    this.y1 = new Float64Array(this.sections);
    this.setSlope(0);
  }

  get active(): boolean {
    return Math.abs(this.slope) > 0.01;
  }

  /** Slope in dB/octave (negative = less treble). */
  setSlope(dbPerOctave: number): void {
    this.slope = dbPerOctave;
    const gamma = -dbPerOctave / (20 * Math.log10(2));
    const ratio = Math.pow(2, gamma);
    const nyq = this.sampleRate * 0.49;
    const w = (2 * Math.PI * 1000) / this.sampleRate;
    const cw = Math.cos(w);
    const sw = Math.sin(w);
    let mag = 1;
    for (let i = 0; i < this.sections; i++) {
      const fz = Math.min(this.poles[i] * ratio, nyq);
      const cz = 1 / Math.tan((Math.PI * fz) / this.sampleRate);
      const cp = this.cp[i];
      const b0 = (1 + cz) / (1 + cp);
      const b1 = (1 - cz) / (1 + cp);
      const a1 = (1 - cp) / (1 + cp);
      this.b0[i] = b0;
      this.b1[i] = b1;
      this.a1[i] = a1;
      // |b0 + b1·e^(-jw)| / |1 + a1·e^(-jw)|
      const nr = b0 + b1 * cw;
      const ni = -b1 * sw;
      const dr = 1 + a1 * cw;
      const di = -a1 * sw;
      mag *= Math.sqrt((nr * nr + ni * ni) / (dr * dr + di * di));
    }
    this.norm = 1 / mag;
  }

  process(buf: Float32Array, n: number, offset = 0): void {
    const { b0, b1, a1, x1, y1, sections, norm } = this;
    for (let i = offset; i < offset + n; i++) {
      let x = buf[i];
      for (let s = 0; s < sections; s++) {
        const y = b0[s] * x + b1[s] * x1[s] - a1[s] * y1[s];
        x1[s] = x;
        y1[s] = y;
        x = y;
      }
      buf[i] = x * norm;
    }
  }

  reset(): void {
    this.x1.fill(0);
    this.y1.fill(0);
  }

  isFinite(): boolean {
    for (let s = 0; s < this.sections; s++) if (!Number.isFinite(this.y1[s])) return false;
    return true;
  }
}

/**
 * Sample and hold: only keeps one value every 1/rate seconds, without an anti-aliasing filter. This is
 * intentional: the lesson on sampling lets the aliasing be heard.
 */
export class SampleHold {
  private acc = 1;
  private held = 0;
  rate = 0;

  constructor(private readonly sampleRate: number) {}

  process(buf: Float32Array, n: number): void {
    if (this.rate <= 0) return;
    const step = this.rate / this.sampleRate;
    let acc = this.acc;
    let held = this.held;
    for (let i = 0; i < n; i++) {
      acc += step;
      if (acc >= 1) {
        acc -= Math.floor(acc);
        held = buf[i];
      }
      buf[i] = held;
    }
    this.acc = acc;
    this.held = held;
  }
}

/**
 * Two SVFs in series, set as a Butterworth: 24 dB/octave. Steep enough for "Soften the highs" to be clearly
 * heard, even on a phone speaker.
 */
export class Svf4 {
  private readonly a: Svf;
  private readonly b: Svf;

  constructor(sampleRate: number, mode: 'lowpass' | 'highpass') {
    this.a = new Svf(sampleRate, mode);
    this.b = new Svf(sampleRate, mode);
  }

  setFrequency(freq: number): void {
    this.a.setFrequency(freq, 0.5412);
    this.b.setFrequency(freq, 1.3066);
  }

  process(buf: Float32Array, n: number, offset = 0): void {
    this.a.process(buf, n, offset);
    this.b.process(buf, n, offset);
  }

  reset(): void {
    this.a.reset();
    this.b.reset();
  }

  isFinite(): boolean {
    return this.a.isFinite() && this.b.isFinite();
  }
}

/** Biquad in direct form I (coefficients already divided by a0). Used to measure, not to color the sound. */
export class Biquad {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  constructor(
    private readonly b0: number,
    private readonly b1: number,
    private readonly b2: number,
    private readonly a1: number,
    private readonly a2: number,
  ) {}

  process(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/**
 * K-weighting of ITU-R BS.1770 (a +4 dB shelf in the highs, a high-pass around 38 Hz), for any sample rate
 * (analog prototypes from libebur128).
 */
export function kWeighting(sampleRate: number): [Biquad, Biquad] {
  let k = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
  const vh = Math.pow(10, 3.999843853973347 / 20);
  const vb = Math.pow(vh, 0.4996667741545416);
  let q = 0.7071752369554196;
  let a0 = 1 + k / q + k * k;
  const shelf = new Biquad(
    (vh + (vb * k) / q + k * k) / a0,
    (2 * (k * k - vh)) / a0,
    (vh - (vb * k) / q + k * k) / a0,
    (2 * (k * k - 1)) / a0,
    (1 - k / q + k * k) / a0,
  );
  k = Math.tan((Math.PI * 38.13547087602444) / sampleRate);
  q = 0.5003270373238773;
  a0 = 1 + k / q + k * k;
  const highpass = new Biquad(1, -2, 1, (2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0);
  return [shelf, highpass];
}

/** 4th-order Butterworth high-pass (24 dB/octave), as two biquads. */
export function butterworthHighpass4(freq: number, sampleRate: number): [Biquad, Biquad] {
  const w0 = (2 * Math.PI * Math.min(freq, 0.4 * sampleRate)) / sampleRate;
  const cos = Math.cos(w0);
  const make = (q: number) => {
    const alpha = Math.sin(w0) / (2 * q);
    const a0 = 1 + alpha;
    return new Biquad((1 + cos) / 2 / a0, -(1 + cos) / a0, (1 + cos) / 2 / a0, (-2 * cos) / a0, (1 - alpha) / a0);
  };
  return [make(0.5411961), make(1.306563)];
}
