import { findVariant } from './catalog';
import { OnePoleLowpass, SampleHold, Svf4, Tilt } from './filters';
import { BoundedWalk, Generator, SpectrogramMessage, Tone, VossMcCartney } from './generators';
import { mixSeed, Rng } from './rng';
import { FilterChain, LayerSpec, SourceSpec } from './types';

/**
 * Les réglages avancent par pas de CHUNK échantillons, toujours alignés sur le compteur absolu
 * d'échantillons : le résultat ne dépend pas de la taille des blocs demandés par le navigateur.
 */
export const CHUNK = 32;

const DELAY_SIZE = 1024;
const DELAY_MASK = DELAY_SIZE - 1;

/** Constante de lissage par pas, pour un temps de réponse `ms`. */
export function smoothingCoef(ms: number, sampleRate: number): number {
  return 1 - Math.exp(-CHUNK / ((ms / 1000) * sampleRate));
}

/** Passe-bas et passe-haut (24 dB/octave), pente, sur deux canaux, avec des coupures lissées (pas de clic). */
export class FilterBank {
  private readonly lpL: Svf4;
  private readonly lpR: Svf4;
  private readonly opL: OnePoleLowpass;
  private readonly opR: OnePoleLowpass;
  private readonly hpL: Svf4;
  private readonly hpR: Svf4;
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
  private onePole = false;

  constructor(sampleRate: number) {
    this.lpL = new Svf4(sampleRate, 'lowpass');
    this.lpR = new Svf4(sampleRate, 'lowpass');
    this.opL = new OnePoleLowpass(sampleRate);
    this.opR = new OnePoleLowpass(sampleRate);
    this.hpL = new Svf4(sampleRate, 'highpass');
    this.hpR = new Svf4(sampleRate, 'highpass');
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
    const mode = lp?.mode === 'onepole';
    if (mode !== this.onePole) {
      this.onePole = mode;
      this.lpL.reset();
      this.lpR.reset();
      this.opL.reset();
      this.opR.reset();
    }
    const hp = chain.highpass;
    this.hpTarget = hp?.on ? clamp(hp.freq, this.minFreq, 8000) : this.minFreq;
    this.tiltTarget = clamp(chain.tilt ?? 0, -6, 6);
    if (immediate) {
      this.lpFreq = this.lpTarget;
      this.hpFreq = this.hpTarget;
      this.tiltValue = this.tiltTarget;
      this.applyCoefficients();
    }
  }

  /** Un pas de lissage (appelé au début de chaque CHUNK). */
  step(): void {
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
    this.lpL.setFrequency(this.lpFreq);
    this.lpR.setFrequency(this.lpFreq);
    this.opL.setFrequency(this.lpFreq);
    this.opR.setFrequency(this.lpFreq);
    this.hpL.setFrequency(this.hpFreq);
    this.hpR.setFrequency(this.hpFreq);
    if (this.tiltValue !== 0 || this.tiltL.active) {
      this.tiltL.setSlope(this.tiltValue);
      this.tiltR.setSlope(this.tiltValue);
    }
  }

  process(left: Float32Array, right: Float32Array | null, n: number, offset = 0): void {
    if (this.hpFreq > this.minFreq * 1.001) {
      this.hpL.process(left, n, offset);
      if (right) this.hpR.process(right, n, offset);
    } else {
      this.hpL.reset();
      this.hpR.reset();
    }
    if (this.lpFreq < this.maxFreq * 0.999) {
      if (this.onePole) {
        this.opL.process(left, n, offset);
        if (right) this.opR.process(right, n, offset);
      } else {
        this.lpL.process(left, n, offset);
        if (right) this.lpR.process(right, n, offset);
      }
    } else {
      this.lpL.reset();
      this.lpR.reset();
      this.opL.reset();
      this.opR.reset();
    }
    if (this.tiltL.active) {
      this.tiltL.process(left, n, offset);
      if (right) this.tiltR.process(right, n, offset);
    } else {
      this.tiltL.reset();
      this.tiltR.reset();
    }
  }

  /** Remet à zéro un filtre devenu instable (NaN) : mieux vaut un petit saut qu'un silence définitif. */
  heal(): void {
    if (!this.lpL.isFinite() || !this.lpR.isFinite()) {
      this.lpL.reset();
      this.lpR.reset();
    }
    if (!this.hpL.isFinite() || !this.hpR.isFinite()) {
      this.hpL.reset();
      this.hpR.reset();
    }
    if (!this.opL.isFinite() || !this.opR.isFinite()) {
      this.opL.reset();
      this.opR.reset();
    }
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

/** Une paire de générateurs (gauche, droite) pour une source donnée. */
class Voice {
  readonly left: Generator;
  readonly right: Generator | null;
  readonly norm: number;

  constructor(
    readonly key: string,
    source: SourceSpec,
    sampleRate: number,
    seed: number,
  ) {
    if (source.kind === 'noise') {
      const def = findVariant(source.color, source.variant);
      this.left = def.create(new Rng(mixSeed(seed, 1)), sampleRate);
      this.right = def.create(new Rng(mixSeed(seed, 2)), sampleRate);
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
    this.apply(source);
  }

  /** Réglages qui ne demandent pas de recréer les générateurs. */
  apply(source: SourceSpec): void {
    for (const gen of [this.left, this.right]) {
      if (!gen) continue;
      if (source.kind === 'noise') {
        if (gen instanceof VossMcCartney) gen.setMask(source.vossMask ?? 0xffff);
        if (gen instanceof BoundedWalk) gen.step = source.walkStep ?? 0.02;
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
 * Une couche : une source stéréo, sa largeur, ses filtres, son volume.
 * Les changements de variante se font en fondu enchaîné, les apparitions et disparitions en fondu.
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

  /** Valeurs au début et à la fin du pas en cours, interpolées échantillon par échantillon. */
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
    this.swellRng = new Rng(mixSeed(seed, 99));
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
      // Une nouvelle variante pendant un fondu en cours : on abandonne l'ancienne voix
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
    if (this.voice.right === null) return 0;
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
    // Largeur : G = a·n1 + b·n2, D = a·n1 - b·n2, avec a² + b² = 1 et une corrélation de 1 - largeur
    this.side1 = Math.sqrt(this.width / 2);
    this.mid1 = Math.sqrt(1 - this.width / 2);
  }

  /** Avance les réglages d'un pas. */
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
    this.computeEnds();
    if (this.oldVoice && this.oldW0 === 0 && this.oldW1 === 0) this.oldVoice = null;
    this.hold[0].rate = this.hold[1].rate = Math.max(0, this.spec.hold ?? 0);
  }

  /**
   * Ajoute n échantillons de la couche dans outL/outR à partir de `offset`.
   * `pos` est la position dans le pas en cours (0 = début d'un pas).
   */
  render(outL: Float32Array, outR: Float32Array, offset: number, n: number, pos: number): void {
    if (pos === 0) this.step();
    const { aL, aR, bL, bR } = this;
    const voice = this.voice;
    voice.left.fill(aL, n);
    if (voice.right) voice.right.fill(aR, n);

    const old = this.oldVoice;
    if (old) {
      old.left.fill(bL, n);
      if (old.right) old.right.fill(bR, n);
    }

    const inv = 1 / CHUNK;
    const stereo = voice.right !== null;
    for (let i = 0; i < n; i++) {
      const t = (pos + i + 1) * inv;
      const wn = this.newW0 + (this.newW1 - this.newW0) * t;
      let l = aL[i] * wn;
      let r = stereo ? aR[i] * wn : l;
      if (old) {
        const wo = this.oldW0 + (this.oldW1 - this.oldW0) * t;
        l += bL[i] * wo;
        r += (old.right ? bR[i] : bL[i]) * wo;
      }
      const mid = this.mid0 + (this.mid1 - this.mid0) * t;
      const side = this.side0 + (this.side1 - this.side0) * t;
      aL[i] = mid * l + side * r;
      aR[i] = mid * l - side * r;
    }

    if ((this.spec.hold ?? 0) > 0) {
      this.hold[0].process(aL, n);
      this.hold[1].process(aR, n);
    }
    this.filters.process(aL, aR, n);
    this.applyDelay(n, pos);

    for (let i = 0; i < n; i++) {
      const t = (pos + i + 1) * inv;
      const a = this.amp0 + (this.amp1 - this.amp0) * t;
      outL[offset + i] += aL[i] * a;
      outR[offset + i] += aR[i] * a;
    }

    if (pos + n === CHUNK && !Number.isFinite(aL[n - 1] + aR[n - 1])) this.filters.heal();
  }

  /** Ligne à retard fractionnaire (interpolation linéaire). L'historique est toujours tenu à jour. */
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
