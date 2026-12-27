import { Biquad, butterworthHighpass4, kWeighting } from './filters';
import { CHUNK, FilterBank, Layer, smoothingCoef } from './layer';
import { hashString, mixSeed } from './rng';
import { EngineCommand, EngineEvent, Scene } from './types';

/**
 * Soft limiter: a peak follower (1 ms attack, 250 ms release) that lowers the gain above the threshold, then
 * a rounded clipper for whatever still gets through. The mix never clips.
 */
class SoftLimiter {
  private env = 0;
  private readonly attack: number;
  private readonly release: number;
  private readonly threshold = 0.7;

  constructor(sampleRate: number) {
    this.attack = 1 - Math.exp(-1 / (0.001 * sampleRate));
    this.release = 1 - Math.exp(-1 / (0.25 * sampleRate));
  }

  process(left: Float32Array, right: Float32Array, offset: number, n: number): void {
    const thr = this.threshold;
    let env = this.env;
    for (let i = offset; i < offset + n; i++) {
      let l = left[i];
      let r = right[i];
      // Safeguard: a NaN must never reach the output
      if (l !== l) l = 0;
      if (r !== r) r = 0;
      const peak = Math.max(Math.abs(l), Math.abs(r));
      env += (peak - env) * (peak > env ? this.attack : this.release);
      if (env > thr) {
        const g = thr / env;
        l *= g;
        r *= g;
      }
      left[i] = softClip(l);
      right[i] = softClip(r);
    }
    this.env = env;
  }
}

/**
 * Loudness ceiling, per channel (K-weighting of ITU-R BS.1770, like the colors at full volume, calibrated to
 * -22 LUFS). Stacking layers or pushing the volumes does not go beyond it.
 */
export const LOUDNESS_CEILING = -20;

/**
 * Treble ceiling: level, per channel, of what is above 8 kHz (dBFS). This is where white, grey, blue and
 * violet become harsh, and where the ear gets damaged the fastest.
 */
export const TREBLE_CEILING = -32;

/** The highs measured by the ceiling: above this frequency. */
export const TREBLE_FROM = 8000;

/**
 * Safety ceiling: whatever the settings, the sound never exceeds the two ceilings above. The gain drops
 * quickly (50 ms) when a ceiling is crossed and rises slowly (2 s); for a steady noise, this amounts to a
 * fixed gain, without pumping. Measurement and gain work sample by sample: the result does not depend on the
 * block size.
 */
class SafetyCeiling {
  private readonly kl: [Biquad, Biquad];
  private readonly kr: [Biquad, Biquad];
  private readonly tl: [Biquad, Biquad];
  private readonly tr: [Biquad, Biquad];
  private readonly loudCoef: number;
  private readonly trebleCoef: number;
  private readonly attack: number;
  private readonly release: number;
  private readonly loudLimit = Math.pow(10, (LOUDNESS_CEILING + 0.691) / 10);
  private readonly trebleLimit = Math.pow(10, TREBLE_CEILING / 10);
  private loud = 0;
  private treble = 0;
  /** Gain currently applied (1: nothing is held back). */
  gain = 1;

  constructor(sampleRate: number) {
    this.kl = kWeighting(sampleRate);
    this.kr = kWeighting(sampleRate);
    this.tl = butterworthHighpass4(TREBLE_FROM, sampleRate);
    this.tr = butterworthHighpass4(TREBLE_FROM, sampleRate);
    const coef = (seconds: number) => 1 - Math.exp(-1 / (seconds * sampleRate));
    // Loudness over one second (the lows fluctuate); highs over 150 ms (enough samples to be stable)
    this.loudCoef = coef(1);
    this.trebleCoef = coef(0.15);
    this.attack = coef(0.05);
    this.release = coef(2);
  }

  process(left: Float32Array, right: Float32Array, offset: number, n: number): void {
    const [kl1, kl2] = this.kl;
    const [kr1, kr2] = this.kr;
    const [tl1, tl2] = this.tl;
    const [tr1, tr2] = this.tr;
    let loud = this.loud;
    let treble = this.treble;
    let gain = this.gain;
    for (let i = offset; i < offset + n; i++) {
      let l = left[i];
      let r = right[i];
      // A NaN would freeze the measurement filters forever
      if (l !== l) l = 0;
      if (r !== r) r = 0;
      const a = kl2.process(kl1.process(l));
      const b = kr2.process(kr1.process(r));
      loud += ((a * a + b * b) * 0.5 - loud) * this.loudCoef;
      const c = tl2.process(tl1.process(l));
      const d = tr2.process(tr1.process(r));
      treble += ((c * c + d * d) * 0.5 - treble) * this.trebleCoef;
      let target = 1;
      if (loud > this.loudLimit) target = Math.sqrt(this.loudLimit / loud);
      if (treble > this.trebleLimit) target = Math.min(target, Math.sqrt(this.trebleLimit / treble));
      gain += (target - gain) * (target < gain ? this.attack : this.release);
      left[i] = l * gain;
      right[i] = r * gain;
    }
    this.loud = loud;
    this.treble = treble;
    this.gain = gain;
  }
}

function softClip(x: number): number {
  const a = Math.abs(x);
  if (a <= 0.85) return x;
  const y = 0.85 + 0.15 * Math.tanh((a - 0.85) / 0.15);
  return x < 0 ? -y : y;
}

/**
 * The engine: a mix of layers, a main volume, overall filters, a play/pause fade and a sleep timer, all
 * computed in the audio thread.
 * No allocation in render() in steady state.
 */
export class Engine {
  readonly sampleRate: number;
  onEvent: ((event: EngineEvent) => void) | null = null;

  private layers: Layer[] = [];
  private readonly master: FilterBank;
  private readonly limiter: SoftLimiter;
  private readonly ceiling: SafetyCeiling;
  private readonly masterCoef: number;
  private readonly seed: number;
  private masterGain = 1;
  private masterTarget = 1;
  private master0 = 1;
  private master1 = 1;
  private sleep0 = 1;
  private sleep1 = 1;

  private frame = 0;
  private transport = 0;
  private transportTarget = 0;
  private transportStep = 0;
  private pausedNotified = true;

  private sleepEnd = -1;
  private sleepFade = 0;

  constructor(sampleRate: number, seed = 1) {
    this.sampleRate = sampleRate;
    this.seed = seed;
    this.master = new FilterBank(sampleRate);
    this.limiter = new SoftLimiter(sampleRate);
    this.ceiling = new SafetyCeiling(sampleRate);
    this.masterCoef = smoothingCoef(80, sampleRate);
  }

  get playing(): boolean {
    return this.transportTarget > 0;
  }

  get currentFrame(): number {
    return this.frame;
  }

  /** Current gain of the safety ceiling: 1 if nothing is held back, 0.5 if the sound is lowered by 6 dB. */
  get safetyGain(): number {
    return this.ceiling.gain;
  }

  /** Seconds left before the end of the timer, or null. */
  get sleepRemaining(): number | null {
    return this.sleepEnd < 0 ? null : Math.max(0, (this.sleepEnd - this.frame) / this.sampleRate);
  }

  command(cmd: EngineCommand): void {
    switch (cmd.type) {
      case 'scene':
        this.setScene(cmd.scene);
        break;
      case 'play':
        this.play(cmd.fadeMs);
        break;
      case 'pause':
        this.pause(cmd.fadeMs);
        break;
      case 'sleep':
        this.setSleepTimer(cmd.seconds, cmd.fadeSeconds);
        break;
    }
  }

  setScene(scene: Scene): void {
    const silent = this.transport === 0 && this.transportTarget === 0;
    const seen = new Set<string>();
    for (const spec of scene.layers) {
      seen.add(spec.id);
      const existing = this.layers.find((l) => l.id === spec.id && !l.finished);
      if (existing) {
        existing.update(spec);
      } else {
        const seed = spec.seed ?? mixSeed(hashString(spec.id), this.seed);
        // When stopped, a fade-in is useless: resuming playback will do one
        this.layers.push(new Layer(spec, this.sampleRate, seed, !silent));
      }
    }
    if (silent) {
      this.layers = this.layers.filter((l) => seen.has(l.id));
    } else {
      for (const layer of this.layers) if (!seen.has(layer.id)) layer.remove();
    }
    this.masterTarget = Math.max(0, Math.min(2, scene.master.gain));
    this.master.configure(scene.master, silent);
    if (silent) this.masterGain = this.masterTarget;
  }

  play(fadeMs = 400): void {
    this.transportTarget = 1;
    this.transportStep = 1 / Math.max(1, (fadeMs / 1000) * this.sampleRate);
    this.pausedNotified = false;
  }

  pause(fadeMs = 400): void {
    this.transportTarget = 0;
    this.transportStep = 1 / Math.max(1, (fadeMs / 1000) * this.sampleRate);
  }

  /**
   * Timer: the sound goes out after `seconds`, with a fade over the last `fadeSeconds` seconds (a steady drop
   * in dB, more natural to the ear than a linear one).
   */
  setSleepTimer(seconds: number | null, fadeSeconds = 120): void {
    if (seconds === null || seconds <= 0) {
      this.sleepEnd = -1;
      return;
    }
    this.sleepEnd = this.frame + Math.round(seconds * this.sampleRate);
    this.sleepFade = Math.max(1, Math.round(Math.min(fadeSeconds, seconds) * this.sampleRate));
  }

  private sleepGainAt(frame: number): number {
    if (this.sleepEnd < 0) return 1;
    const remaining = this.sleepEnd - frame;
    if (remaining >= this.sleepFade) return 1;
    if (remaining <= 0) return 0;
    const x = remaining / this.sleepFade;
    return Math.pow(10, (-60 * (1 - x)) / 20) * Math.min(1, x * 20);
  }

  private step(): void {
    this.master0 = this.master1;
    this.sleep0 = this.sleep1;
    this.masterGain += (this.masterTarget - this.masterGain) * this.masterCoef;
    if (Math.abs(this.masterGain - this.masterTarget) < 1e-5) this.masterGain = this.masterTarget;
    this.master.step();
    this.master1 = this.masterGain;
    this.sleep1 = this.sleepGainAt(this.frame + CHUNK);
    if (this.layers.some((l) => l.finished)) this.layers = this.layers.filter((l) => !l.finished);
  }

  /** Fills both channels (overwrites their content). */
  render(left: Float32Array, right: Float32Array, frames: number): void {
    let done = 0;
    while (done < frames) {
      const pos = this.frame % CHUNK;
      const n = Math.min(frames - done, CHUNK - pos);
      this.renderPart(left, right, done, n, pos);
      done += n;
      this.frame += n;
    }
  }

  private renderPart(left: Float32Array, right: Float32Array, offset: number, n: number, pos: number): void {
    for (let i = offset; i < offset + n; i++) {
      left[i] = 0;
      right[i] = 0;
    }

    if (this.sleepEnd >= 0 && this.frame >= this.sleepEnd) {
      this.sleepEnd = -1;
      this.transport = 0;
      this.transportTarget = 0;
      this.pausedNotified = true;
      this.onEvent?.({ type: 'ended' });
    }

    if (this.transport === 0 && this.transportTarget === 0) {
      if (!this.pausedNotified) {
        this.pausedNotified = true;
        this.onEvent?.({ type: 'paused' });
      }
      return;
    }

    if (pos === 0) this.step();
    for (const layer of this.layers) layer.render(left, right, offset, n, pos);
    this.master.process(left, right, n, offset, pos);

    // Main volume, then safety ceiling: it measures the sound as set, before the playback and timer fades
    // (which only lower it), and so is not caught off guard at startup
    const inv = 1 / CHUNK;
    for (let i = 0; i < n; i++) {
      const m = this.master0 + (this.master1 - this.master0) * (pos + i + 1) * inv;
      left[offset + i] *= m;
      right[offset + i] *= m;
    }
    this.ceiling.process(left, right, offset, n);

    let tr = this.transport;
    const target = this.transportTarget;
    const stepT = this.transportStep;
    for (let i = 0; i < n; i++) {
      if (tr !== target) tr = target > tr ? Math.min(target, tr + stepT) : Math.max(target, tr - stepT);
      const sl = this.sleep0 + (this.sleep1 - this.sleep0) * (pos + i + 1) * inv;
      // Playback fade with a power curve: gentler at the start of the rise
      const g = sl * tr * tr;
      left[offset + i] *= g;
      right[offset + i] *= g;
    }
    this.transport = tr;
    this.limiter.process(left, right, offset, n);
  }
}
