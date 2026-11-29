import { CHUNK, FilterBank, Layer, smoothingCoef } from './layer';
import { hashString, mixSeed } from './rng';
import { EngineCommand, EngineEvent, Scene } from './types';

/**
 * Limiteur doux : un suiveur de crête (attaque 1 ms, relâchement 250 ms) qui baisse le gain au-dessus
 * du seuil, puis un écrêtage arrondi pour ce qui passerait quand même. Le mélange ne sature jamais.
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
      // Garde-fou : un NaN ne doit jamais atteindre la sortie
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

function softClip(x: number): number {
  const a = Math.abs(x);
  if (a <= 0.85) return x;
  const y = 0.85 + 0.15 * Math.tanh((a - 0.85) / 0.15);
  return x < 0 ? -y : y;
}

/**
 * Le moteur : un mélange de couches, un volume général, des filtres généraux, un fondu de
 * lecture/pause et une minuterie de sommeil, le tout calculé dans le fil audio.
 * Aucune allocation dans render() en régime normal.
 */
export class Engine {
  readonly sampleRate: number;
  onEvent: ((event: EngineEvent) => void) | null = null;

  private layers: Layer[] = [];
  private readonly master: FilterBank;
  private readonly limiter: SoftLimiter;
  private readonly masterCoef: number;
  private readonly seed: number;
  private masterGain = 1;
  private masterTarget = 1;
  private master0 = 1;
  private master1 = 1;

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
    this.masterCoef = smoothingCoef(80, sampleRate);
  }

  get playing(): boolean {
    return this.transportTarget > 0;
  }

  get currentFrame(): number {
    return this.frame;
  }

  /** Secondes restantes avant la fin de la minuterie, ou null. */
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
        // À l'arrêt, inutile de faire un fondu d'entrée : la reprise de lecture en fera un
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
   * Minuterie : le son s'éteint après `seconds`, avec un fondu sur les `fadeSeconds` dernières
   * secondes (baisse régulière en dB, plus naturelle à l'oreille qu'une baisse linéaire).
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
    this.masterGain += (this.masterTarget - this.masterGain) * this.masterCoef;
    if (Math.abs(this.masterGain - this.masterTarget) < 1e-5) this.masterGain = this.masterTarget;
    this.master.step();
    this.master1 = this.masterGain * this.sleepGainAt(this.frame + CHUNK);
    if (this.layers.some((l) => l.finished)) this.layers = this.layers.filter((l) => !l.finished);
  }

  /** Remplit les deux canaux (écrase leur contenu). */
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

    const inv = 1 / CHUNK;
    let tr = this.transport;
    const target = this.transportTarget;
    const stepT = this.transportStep;
    for (let i = 0; i < n; i++) {
      if (tr !== target) tr = target > tr ? Math.min(target, tr + stepT) : Math.max(target, tr - stepT);
      const m = this.master0 + (this.master1 - this.master0) * (pos + i + 1) * inv;
      // Fondu de lecture en courbe de puissance : plus doux au début de la montée
      const g = m * tr * tr;
      left[offset + i] *= g;
      right[offset + i] *= g;
    }
    this.transport = tr;
    this.limiter.process(left, right, offset, n);
  }
}
