import { findVariant } from './catalog';
import { OnePoleHighpass, OnePoleLowpass, SampleHold, Svf, Svf4, Tilt } from './filters';
import {
  BoundedWalk,
  Generator,
  isStereo,
  RainDrops,
  SpectrogramMessage,
  StereoGenerator,
  Tone,
  VelvetNoise,
  VossMcCartney,
} from './generators';
import { hashString, mixSeed, Rng } from './rng';
import { FilterChain, FilterMode, LayerSpec, SourceSpec } from './types';

/**
 * The settings advance in steps of CHUNK samples, always aligned with the absolute sample counter: the result
 * does not depend on the block size requested by the browser.
 */
export const CHUNK = 32;

const DELAY_SIZE = 1024;

/** Default density of velvet (impulses per second) and reference density of its calibration. */
export const VELVET_DENSITY = 2000;
const DELAY_MASK = DELAY_SIZE - 1;

/** Smoothing constant per step, for a response time of `ms`. */
export function smoothingCoef(ms: number, sampleRate: number): number {
  return 1 - Math.exp(-CHUNK / ((ms / 1000) * sampleRate));
}

interface MonoFilter {
  setFrequency(freq: number): void;
  process(buf: Float32Array, n: number, offset?: number): void;
  reset(): void;
  isFinite(): boolean;
}

/** Length of the crossfade when the slope of a filter changes. */
const SLOPE_FADE_MS = 50;

/**
 * A stereo filter (low-pass or high-pass) with a choice of slope: 24, 12 or 6 dB/octave.
 * Changing the slope crossfades between the old and the new filter: no click.
 */
class SlopedFilter {
  private readonly bank: Record<FilterMode, [MonoFilter, MonoFilter]>;
  private mode: FilterMode = 'svf';
  private prev: FilterMode | null = null;
  private fade = 1;
  private fade0 = 1;
  private fade1 = 1;
  private freq = -1;
  private readonly fadeStep: number;
  private readonly tmpL = new Float32Array(CHUNK);
  private readonly tmpR = new Float32Array(CHUNK);

  constructor(sampleRate: number, type: 'lowpass' | 'highpass') {
    const pair = (make: () => MonoFilter): [MonoFilter, MonoFilter] => [make(), make()];
    this.bank = {
      svf: pair(() => new Svf4(sampleRate, type)),
      svf12: pair(() => new Svf(sampleRate, type)),
      onepole: pair(() => (type === 'lowpass' ? new OnePoleLowpass(sampleRate) : new OnePoleHighpass(sampleRate))),
    };
    this.fadeStep = CHUNK / ((SLOPE_FADE_MS / 1000) * sampleRate);
  }

  setMode(mode: FilterMode, immediate: boolean): void {
    if (mode === this.mode) return;
    const [l, r] = this.bank[mode];
    l.reset();
    r.reset();
    if (this.freq > 0) {
      l.setFrequency(this.freq);
      r.setFrequency(this.freq);
    }
    // A new slope during a fade: drop the oldest one
    this.prev = immediate ? null : this.mode;
    this.fade = this.fade1 = immediate ? 1 : 0;
    this.mode = mode;
  }

  setFrequency(freq: number): void {
    this.freq = freq;
    const [l, r] = this.bank[this.mode];
    l.setFrequency(freq);
    r.setFrequency(freq);
    if (this.prev) {
      const [pl, pr] = this.bank[this.prev];
      pl.setFrequency(freq);
      pr.setFrequency(freq);
    }
  }

  /** One step of the fade (start of each CHUNK). */
  step(): void {
    this.fade0 = this.fade1;
    if (this.prev) {
      this.fade = Math.min(1, this.fade + this.fadeStep);
      this.fade1 = this.fade;
      if (this.fade0 === 1) this.prev = null;
    }
  }

  process(left: Float32Array, right: Float32Array | null, n: number, offset: number, pos: number): void {
    const [l, r] = this.bank[this.mode];
    const prev = this.prev;
    if (prev) {
      const { tmpL, tmpR } = this;
      for (let i = 0; i < n; i++) {
        tmpL[i] = left[offset + i];
        if (right) tmpR[i] = right[offset + i];
      }
      const [pl, pr] = this.bank[prev];
      pl.process(tmpL, n);
      if (right) pr.process(tmpR, n);
      l.process(left, n, offset);
      if (right) r.process(right, n, offset);
      const inv = 1 / CHUNK;
      for (let i = 0; i < n; i++) {
        const g = this.fade0 + (this.fade1 - this.fade0) * (pos + i + 1) * inv;
        left[offset + i] = left[offset + i] * g + tmpL[i] * (1 - g);
        if (right) right[offset + i] = right[offset + i] * g + tmpR[i] * (1 - g);
      }
    } else {
      l.process(left, n, offset);
      if (right) r.process(right, n, offset);
    }
  }

  reset(): void {
    for (const [l, r] of Object.values(this.bank)) {
      l.reset();
      r.reset();
    }
  }

  /** Resets a filter that became unstable (NaN): better a small jump than permanent silence. */
  heal(): void {
    for (const [l, r] of Object.values(this.bank)) {
      if (!l.isFinite() || !r.isFinite()) {
        l.reset();
        r.reset();
      }
    }
  }
}

/**
 * Low-pass and high-pass (with a choice of slope), overall tilt, on two channels, with smoothed cutoffs (no
 * click).
 */
export class FilterBank {
  private readonly lp: SlopedFilter;
  private readonly hp: SlopedFilter;
  private readonly tiltL: Tilt;
  private readonly tiltR: Tilt;
  private readonly maxFreq: number;
  private readonly minFreq = 10;
  private readonly coef: number;
  private lpTarget: number;
  private lpFreq: number;
  private hpTarget: number;
  private hpFreq: number;
  private tiltTarget = 0;
  private tiltValue = 0;

  constructor(sampleRate: number) {
    this.lp = new SlopedFilter(sampleRate, 'lowpass');
    this.hp = new SlopedFilter(sampleRate, 'highpass');
    this.tiltL = new Tilt(sampleRate);
    this.tiltR = new Tilt(sampleRate);
    this.maxFreq = Math.min(22000, sampleRate * 0.45);
    this.lpTarget = this.lpFreq = this.maxFreq;
    this.hpTarget = this.hpFreq = this.minFreq;
    this.coef = smoothingCoef(60, sampleRate);
  }

  configure(chain: FilterChain, immediate: boolean): void {
    const lp = chain.lowpass;
    this.lpTarget = lp?.on ? clamp(lp.freq, 20, this.maxFreq) : this.maxFreq;
    this.lp.setMode(lp?.mode ?? 'svf', immediate);
    const hp = chain.highpass;
    this.hpTarget = hp?.on ? clamp(hp.freq, this.minFreq, 8000) : this.minFreq;
    this.hp.setMode(hp?.mode ?? 'svf', immediate);
    this.tiltTarget = clamp(chain.tilt ?? 0, -6, 6);
    if (immediate) {
      this.lpFreq = this.lpTarget;
      this.hpFreq = this.hpTarget;
      this.tiltValue = this.tiltTarget;
      this.applyCoefficients();
    }
  }

  /** One smoothing step (called at the start of each CHUNK). */
  step(): void {
    this.lp.step();
    this.hp.step();
    let changed = false;
    if (this.lpFreq !== this.lpTarget) {
      this.lpFreq = approachLog(this.lpFreq, this.lpTarget, this.coef);
      changed = true;
    }
    if (this.hpFreq !== this.hpTarget) {
      this.hpFreq = approachLog(this.hpFreq, this.hpTarget, this.coef);
      changed = true;
    }
    if (this.tiltValue !== this.tiltTarget) {
      this.tiltValue += (this.tiltTarget - this.tiltValue) * this.coef;
      if (Math.abs(this.tiltValue - this.tiltTarget) < 0.005) this.tiltValue = this.tiltTarget;
      changed = true;
    }
    if (changed) this.applyCoefficients();
  }

  private applyCoefficients(): void {
    this.lp.setFrequency(this.lpFreq);
    this.hp.setFrequency(this.hpFreq);
    if (this.tiltValue !== 0 || this.tiltL.active) {
      this.tiltL.setSlope(this.tiltValue);
      this.tiltR.setSlope(this.tiltValue);
    }
  }

  /** `pos`: position within the current step, so that the fades do not depend on the block size. */
  process(left: Float32Array, right: Float32Array | null, n: number, offset = 0, pos = 0): void {
    if (this.hpFreq > this.minFreq * 1.001) this.hp.process(left, right, n, offset, pos);
    else this.hp.reset();
    if (this.lpFreq < this.maxFreq * 0.999) this.lp.process(left, right, n, offset, pos);
    else this.lp.reset();
    if (this.tiltL.active) {
      this.tiltL.process(left, n, offset);
      if (right) this.tiltR.process(right, n, offset);
    } else {
      this.tiltL.reset();
      this.tiltR.reset();
    }
  }

  /** Resets a filter that became unstable (NaN): better a small jump than permanent silence. */
  heal(): void {
    this.lp.heal();
    this.hp.heal();
    if (!this.tiltL.isFinite() || !this.tiltR.isFinite()) {
      this.tiltL.reset();
      this.tiltR.reset();
    }
  }
}

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function approachLog(value: number, target: number, coef: number): number {
  const next = value * Math.pow(target / value, coef);
  return Math.abs(next / target - 1) < 0.002 ? target : next;
}

/**
 * A pair of generators (left, right) for a given source, or a single generator that places its sounds in
 * space itself (raindrops).
 */
class Voice {
  readonly left: Generator;
  readonly right: Generator | null;
  readonly stereo: StereoGenerator | null = null;
  /** Calibration gain (reference loudness), possibly corrected by a setting of the source. */
  norm: number;
  private readonly baseNorm: number;

  constructor(
    readonly key: string,
    source: SourceSpec,
    sampleRate: number,
    seed: number,
  ) {
    if (source.kind === 'noise') {
      const def = findVariant(source.color, source.variant);
      const first = def.create(new Rng(mixSeed(seed, 1)), sampleRate);
      this.left = first;
      if (isStereo(first)) {
        this.stereo = first;
        this.right = null;
      } else {
        this.right = def.create(new Rng(mixSeed(seed, 2)), sampleRate);
      }
      this.norm = def.norm;
    } else if (source.kind === 'tone') {
      this.left = new Tone(sampleRate, source.freq);
      this.right = null;
      this.norm = 0.25;
    } else {
      this.left = new SpectrogramMessage(
        sampleRate,
        { pixels: source.pixels, rows: source.rows, cols: source.cols },
        source.columnMs,
        source.fLow,
        source.fHigh,
      );
      this.right = null;
      this.norm = 0.5;
    }
    this.baseNorm = this.norm;
    this.apply(source);
  }

  /** Settings that do not require recreating the generators. */
  apply(source: SourceSpec): void {
    for (const gen of [this.left, this.right]) {
      if (!gen) continue;
      if (source.kind === 'noise') {
        if (gen instanceof VossMcCartney) gen.setMask(source.vossMask ?? 0xffff);
        if (gen instanceof BoundedWalk) gen.step = source.walkStep ?? 0.02;
        if (gen instanceof VelvetNoise || gen instanceof RainDrops) {
          // Fewer impulses, less energy: compensate to keep the same loudness. For drops, only by half: a
          // sparser rain sounds quieter, and its big drops must not become huge
          const density = Math.min(20000, Math.max(20, source.velvetDensity ?? VELVET_DENSITY));
          gen.setDensity(density);
          this.norm = this.baseNorm * Math.pow(VELVET_DENSITY / density, gen instanceof RainDrops ? 0.25 : 0.5);
        }
      } else if (source.kind === 'tone' && gen instanceof Tone) {
        gen.setFrequency(source.freq);
      }
    }
  }
}

export function voiceKey(source: SourceSpec, seed: number): string {
  switch (source.kind) {
    case 'noise':
      return `noise:${source.color}:${source.variant}:${seed}`;
    case 'tone':
      return `tone:${seed}`;
    case 'message':
      return `message:${source.key}:${source.rows}x${source.cols}:${source.columnMs}:${source.fLow}:${source.fHigh}`;
  }
}

/**
 * A layer: a stereo source, its width, its filters, its volume.
 * Variant changes are crossfaded; layers fade in when they appear and out when they disappear.
 */
export class Layer {
  readonly id: string;
  private spec: LayerSpec;
  private voice: Voice;
  private oldVoice: Voice | null = null;
  private xfade = 1;
  private readonly xfadeStep: number;
  private readonly filters: FilterBank;
  private readonly hold: [SampleHold, SampleHold];
  private readonly gainCoef: number;
  private readonly entryStep: number;
  private readonly swellCoef: number;
  private readonly swellRng: Rng;
  private readonly sampleRate: number;
  private readonly seed: number;

  private gain = 0;
  private entry = 0;
  private entryTarget = 1;
  private width = 1;
  private swellDepth = 0;
  private swellTarget = 0.5;
  private swell1 = 0.5;
  private swell2 = 0.5;
  private swellCountdown = 0;

  /** Values at the start and at the end of the current step, interpolated sample by sample. */
  private amp0 = 0;
  private amp1 = 0;
  private newW0 = 1;
  private newW1 = 1;
  private oldW0 = 0;
  private oldW1 = 0;
  private side0 = 0;
  private side1 = 0;
  private mid0 = 1;
  private mid1 = 1;

  private delayCur = 0;
  private delay0 = 0;
  private delay1 = 0;
  private delayWrite = 0;
  private readonly delayL = new Float32Array(DELAY_SIZE);
  private readonly delayR = new Float32Array(DELAY_SIZE);

  private readonly aL = new Float32Array(CHUNK);
  private readonly aR = new Float32Array(CHUNK);
  private readonly bL = new Float32Array(CHUNK);
  private readonly bR = new Float32Array(CHUNK);

  constructor(spec: LayerSpec, sampleRate: number, seed: number, fadeIn: boolean) {
    this.id = spec.id;
    this.spec = spec;
    this.sampleRate = sampleRate;
    this.seed = seed;
    this.voice = new Voice(voiceKey(spec.source, seed), spec.source, sampleRate, seed);
    this.filters = new FilterBank(sampleRate);
    this.filters.configure(spec, true);
    this.hold = [new SampleHold(sampleRate), new SampleHold(sampleRate)];
    this.gainCoef = smoothingCoef(40, sampleRate);
    this.xfadeStep = CHUNK / (0.25 * sampleRate);
    this.entryStep = CHUNK / (0.6 * sampleRate);
    this.swellCoef = smoothingCoef(1800, sampleRate);
    this.swellRng = new Rng(spec.swellGroup ? hashString(`houle:${spec.swellGroup}`) : mixSeed(seed, 99));
    this.entry = fadeIn ? 0 : 1;
    this.gain = this.targetGain();
    this.width = this.targetWidth();
    this.swellDepth = clamp(spec.swell ?? 0, 0, 1);
    this.computeEnds();
    this.amp0 = this.amp1;
    this.newW0 = this.newW1;
    this.oldW0 = this.oldW1;
    this.side0 = this.side1;
    this.mid0 = this.mid1;
  }

  get finished(): boolean {
    return this.entryTarget === 0 && this.entry === 0;
  }

  update(spec: LayerSpec): void {
    const key = voiceKey(spec.source, this.seed);
    if (key !== this.voice.key) {
      // A new variant during a fade: drop the old voice
      this.oldVoice = this.voice;
      this.voice = new Voice(key, spec.source, this.sampleRate, this.seed);
      this.xfade = 0;
    } else {
      this.voice.apply(spec.source);
    }
    this.spec = spec;
    this.filters.configure(spec, false);
    this.entryTarget = 1;
  }

  remove(): void {
    this.entryTarget = 0;
  }

  private targetGain(): number {
    if (this.spec.muted) return 0;
    return clamp(this.spec.gain, 0, 2) * (this.spec.invert ? -1 : 1);
  }

  private targetWidth(): number {
    if (this.voice.right === null && this.voice.stereo === null) return 0;
    return clamp(this.spec.width ?? 1, 0, 1);
  }

  private stepSwell(): void {
    const target = clamp(this.spec.swell ?? 0, 0, 1);
    this.swellDepth += (target - this.swellDepth) * this.gainCoef;
    if (this.swellDepth < 1e-4 && target === 0) {
      this.swellDepth = 0;
      return;
    }
    this.swellCountdown -= CHUNK;
    if (this.swellCountdown <= 0) {
      this.swellTarget = this.swellRng.unit();
      this.swellCountdown = (2.5 + this.swellRng.unit() * 6) * this.sampleRate;
    }
    this.swell1 += (this.swellTarget - this.swell1) * this.swellCoef;
    this.swell2 += (this.swell1 - this.swell2) * this.swellCoef;
  }

  private computeEnds(): void {
    const swellMul = 1 - this.swellDepth * 0.85 * this.swell2;
    this.amp1 = this.gain * this.entry * swellMul;
    const t = this.xfade * Math.PI * 0.5;
    this.newW1 = Math.sin(t) * this.voice.norm;
    this.oldW1 = this.oldVoice && this.xfade < 1 ? Math.cos(t) * this.oldVoice.norm : 0;
    // Width: L = a·n1 + b·n2, R = a·n1 - b·n2, with a² + b² = 1 and a correlation of 1 - width
    this.side1 = Math.sqrt(this.width / 2);
    this.mid1 = Math.sqrt(1 - this.width / 2);
  }

  /** Advances the settings by one step. */
  private step(): void {
    this.amp0 = this.amp1;
    this.newW0 = this.newW1;
    this.oldW0 = this.oldW1;
    this.side0 = this.side1;
    this.mid0 = this.mid1;

    const g = this.targetGain();
    this.gain += (g - this.gain) * this.gainCoef;
    if (Math.abs(this.gain - g) < 1e-5) this.gain = g;
    const w = this.targetWidth();
    this.width += (w - this.width) * this.gainCoef;
    if (Math.abs(this.width - w) < 1e-4) this.width = w;
    if (this.entry !== this.entryTarget) {
      this.entry =
        this.entryTarget > this.entry
          ? Math.min(this.entryTarget, this.entry + this.entryStep)
          : Math.max(this.entryTarget, this.entry - this.entryStep);
    }
    if (this.oldVoice) {
      this.xfade = Math.min(1, this.xfade + this.xfadeStep);
    }
    this.stepSwell();
    this.delay0 = this.delay1;
    const delayTarget = Math.min(DELAY_SIZE - 4, (clamp(this.spec.delay ?? 0, 0, 5) * this.sampleRate) / 1000);
    this.delayCur += (delayTarget - this.delayCur) * this.gainCoef;
    if (Math.abs(this.delayCur - delayTarget) < 1e-3) this.delayCur = delayTarget;
    this.delay1 = this.delayCur;
    this.filters.step();
    // A source already placed in space: the width sets how far its sounds spread
    this.voice.stereo?.setSpread(this.width);
    this.oldVoice?.stereo?.setSpread(this.width);
    this.computeEnds();
    if (this.oldVoice && this.oldW0 === 0 && this.oldW1 === 0) this.oldVoice = null;
    this.hold[0].rate = this.hold[1].rate = Math.max(0, this.spec.hold ?? 0);
  }

  /**
   * Adds n samples of the layer to outL/outR starting at `offset`.
   * `pos` is the position within the current step (0 = start of a step).
   */
  render(outL: Float32Array, outR: Float32Array, offset: number, n: number, pos: number): void {
    if (pos === 0) this.step();
    const { aL, aR, bL, bR } = this;
    const old = this.oldVoice;
    this.fillVoice(this.voice, aL, aR, n, pos);
    if (old) this.fillVoice(old, bL, bR, n, pos);

    const inv = 1 / CHUNK;
    for (let i = 0; i < n; i++) {
      const t = (pos + i + 1) * inv;
      const wn = this.newW0 + (this.newW1 - this.newW0) * t;
      let l = aL[i] * wn;
      let r = aR[i] * wn;
      if (old) {
        const wo = this.oldW0 + (this.oldW1 - this.oldW0) * t;
        l += bL[i] * wo;
        r += bR[i] * wo;
      }
      aL[i] = l;
      aR[i] = r;
    }

    if ((this.spec.hold ?? 0) > 0) {
      this.hold[0].process(aL, n);
      this.hold[1].process(aR, n);
    }
    this.filters.process(aL, aR, n, 0, pos);
    this.applyDelay(n, pos);

    for (let i = 0; i < n; i++) {
      const t = (pos + i + 1) * inv;
      const a = this.amp0 + (this.amp1 - this.amp0) * t;
      outL[offset + i] += aL[i] * a;
      outR[offset + i] += aR[i] * a;
    }

    if (pos + n === CHUNK && !Number.isFinite(aL[n - 1] + aR[n - 1])) this.filters.heal();
  }

  /**
   * The two channels of a voice. Two independent noises are mixed according to the width; a mono source goes
   * through unchanged on both sides; a source already placed in space (the drops) provides its two channels.
   */
  private fillVoice(voice: Voice, L: Float32Array, R: Float32Array, n: number, pos: number): void {
    if (voice.stereo) {
      voice.stereo.fillStereo(L, R, n);
      return;
    }
    voice.left.fill(L, n);
    if (!voice.right) {
      for (let i = 0; i < n; i++) R[i] = L[i];
      return;
    }
    voice.right.fill(R, n);
    const inv = 1 / CHUNK;
    for (let i = 0; i < n; i++) {
      const t = (pos + i + 1) * inv;
      const mid = this.mid0 + (this.mid1 - this.mid0) * t;
      const side = this.side0 + (this.side1 - this.side0) * t;
      const l = L[i];
      const r = R[i];
      L[i] = mid * l + side * r;
      R[i] = mid * l - side * r;
    }
  }

  /** Fractional delay line (linear interpolation). The history is always kept up to date. */
  private applyDelay(n: number, pos: number): void {
    const { aL, aR, delayL, delayR } = this;
    let w = this.delayWrite;
    const active = this.delay0 > 0 || this.delay1 > 0;
    for (let i = 0; i < n; i++) {
      delayL[w] = aL[i];
      delayR[w] = aR[i];
      if (active) {
        const d = this.delay0 + (this.delay1 - this.delay0) * ((pos + i + 1) / CHUNK);
        const di = Math.floor(d);
        const frac = d - di;
        const i0 = (w - di) & DELAY_MASK;
        const i1 = (i0 - 1) & DELAY_MASK;
        aL[i] = delayL[i0] * (1 - frac) + delayL[i1] * frac;
        aR[i] = delayR[i0] * (1 - frac) + delayR[i1] * frac;
      }
      w = (w + 1) & DELAY_MASK;
    }
    this.delayWrite = w;
  }
}
