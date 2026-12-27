import { Fft } from './fft';
import { Rng } from './rng';
import { SpectralShape } from './spectra';

/**
 * Un générateur remplit un tampon, échantillon par échantillon.
 * Tout son état est conservé d'un appel à l'autre : découper un rendu en blocs de 128 ou le faire
 * d'un seul coup doit donner exactement les mêmes échantillons.
 */
export interface Generator {
  fill(out: Float32Array, n: number): void;
}

/** Bruit blanc : des tirages indépendants, uniformes entre -1 et 1. */
export class WhiteUniform implements Generator {
  constructor(private readonly rng: Rng) {}

  fill(out: Float32Array, n: number): void {
    const rng = this.rng;
    for (let i = 0; i < n; i++) out[i] = rng.uniform();
  }
}

/** Bruit blanc gaussien : même couleur, autre distribution des valeurs. */
export class WhiteGauss implements Generator {
  constructor(private readonly rng: Rng) {}

  fill(out: Float32Array, n: number): void {
    const rng = this.rng;
    for (let i = 0; i < n; i++) out[i] = rng.gauss();
  }
}

export const VOSS_ROWS = 16;

/**
 * Voss-McCartney à 16 rangées.
 * La rangée 0 change à chaque échantillon, la rangée j tous les 2^j échantillons : on compte les zéros
 * de poids faible d'un compteur, donc une seule des rangées 1 à 15 change à chaque pas.
 * La sortie est la somme glissante des rangées actives, divisée par 16.
 */
export class VossMcCartney implements Generator {
  private readonly rows = new Float64Array(VOSS_ROWS);
  private counter = 0;
  private sum = 0;
  private mask = (1 << VOSS_ROWS) - 1;

  constructor(private readonly rng: Rng) {
    for (let j = 0; j < VOSS_ROWS; j++) this.rows[j] = rng.uniform();
    this.recomputeSum();
  }

  /** Masque des rangées actives (bit j = rangée j). Utilisé par la démo qui coupe les rangées. */
  setMask(mask: number): void {
    const m = mask & ((1 << VOSS_ROWS) - 1);
    if (m !== this.mask) {
      this.mask = m;
      this.recomputeSum();
    }
  }

  /** Valeurs actuelles des rangées (pour l'animation de la démo). */
  peekRows(target: Float64Array): void {
    target.set(this.rows);
  }

  private recomputeSum(): void {
    let s = 0;
    for (let j = 0; j < VOSS_ROWS; j++) if (this.mask & (1 << j)) s += this.rows[j];
    this.sum = s;
  }

  fill(out: Float32Array, n: number): void {
    const rows = this.rows;
    const rng = this.rng;
    const mask = this.mask;
    let sum = this.sum;
    let counter = this.counter;
    for (let i = 0; i < n; i++) {
      // Rangée 0 : à chaque échantillon
      let v = rng.uniform();
      if (mask & 1) sum += v - rows[0];
      rows[0] = v;
      // Rangées 1 à 15 : celle d'indice (zéros de poids faible + 1)
      counter = (counter + 1) & 0xffff;
      if (counter !== 0) {
        const j = 32 - Math.clz32(counter & -counter);
        if (j < VOSS_ROWS) {
          v = rng.uniform();
          if (mask & (1 << j)) sum += v - rows[j];
          rows[j] = v;
        }
      }
      // La somme glissante accumule des erreurs d'arrondi : on la recalcule tous les 4096 échantillons,
      // toujours aux mêmes instants pour que le résultat ne dépende pas du découpage en blocs.
      if ((counter & 0x0fff) === 0) {
        sum = 0;
        for (let r = 0; r < VOSS_ROWS; r++) if (mask & (1 << r)) sum += rows[r];
      }
      out[i] = sum / VOSS_ROWS;
    }
    this.sum = sum;
    this.counter = counter;
  }
}

/**
 * Coefficients des filtres de Paul Kellet, calculés pour 44,1 kHz : on garde les mêmes fréquences
 * de coupure en Hz quelle que soit la fréquence d'échantillonnage.
 */
function adaptPole(pole: number, gain: number, sampleRate: number): [number, number] {
  const p = Math.pow(pole, 44100 / sampleRate);
  return [p, (gain * (1 - p)) / (1 - pole)];
}

/** Rose de Paul Kellet, version « economy » : trois filtres à un pôle. Précis à ±0,5 dB. */
export class KelletEconomy implements Generator {
  private b0 = 0;
  private b1 = 0;
  private b2 = 0;
  private readonly p: Float64Array;
  private readonly k: Float64Array;

  constructor(private readonly rng: Rng, sampleRate: number) {
    const coefs = [
      adaptPole(0.99765, 0.099046, sampleRate),
      adaptPole(0.963, 0.2965164, sampleRate),
      adaptPole(0.57, 1.0526913, sampleRate),
    ];
    this.p = Float64Array.from(coefs.map((c) => c[0]));
    this.k = Float64Array.from(coefs.map((c) => c[1]));
  }

  fill(out: Float32Array, n: number): void {
    const { p, k, rng } = this;
    let { b0, b1, b2 } = this;
    for (let i = 0; i < n; i++) {
      const w = rng.uniform();
      b0 = p[0] * b0 + w * k[0];
      b1 = p[1] * b1 + w * k[1];
      b2 = p[2] * b2 + w * k[2];
      out[i] = b0 + b1 + b2 + w * 0.1848;
    }
    this.b0 = b0;
    this.b1 = b1;
    this.b2 = b2;
  }
}

/** Rose de Paul Kellet, version « refined » : sept termes. Précis à ±0,05 dB au-dessus de 9 Hz. */
export class KelletRefined implements Generator {
  private readonly b = new Float64Array(7);
  private readonly p: Float64Array;
  private readonly k: Float64Array;

  constructor(private readonly rng: Rng, sampleRate: number) {
    const coefs = [
      adaptPole(0.99886, 0.0555179, sampleRate),
      adaptPole(0.99332, 0.0750759, sampleRate),
      adaptPole(0.969, 0.153852, sampleRate),
      adaptPole(0.8665, 0.3104856, sampleRate),
      adaptPole(0.55, 0.5329522, sampleRate),
    ];
    this.p = Float64Array.from(coefs.map((c) => c[0]));
    this.k = Float64Array.from(coefs.map((c) => c[1]));
  }

  fill(out: Float32Array, n: number): void {
    const { p, k, b, rng } = this;
    for (let i = 0; i < n; i++) {
      const w = rng.uniform();
      b[0] = p[0] * b[0] + w * k[0];
      b[1] = p[1] * b[1] + w * k[1];
      b[2] = p[2] * b[2] + w * k[2];
      b[3] = p[3] * b[3] + w * k[3];
      b[4] = p[4] * b[4] + w * k[4];
      b[5] = -0.7616 * b[5] - w * 0.016898;
      out[i] = b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362;
      b[6] = w * 0.115926;
    }
  }
}

/**
 * Brun par intégrateur à fuite : une marche aléatoire qui revient doucement vers zéro,
 * suivie d'un passe-haut qui retire la composante continue. Pente -6 dB/octave au-dessus de ~8 Hz.
 */
export class LeakyBrown implements Generator {
  private y = 0;
  private hpIn = 0;
  private hpOut = 0;
  private readonly leak: number;
  private readonly r: number;

  constructor(private readonly rng: Rng, sampleRate: number) {
    this.leak = Math.exp((-2 * Math.PI * 8) / sampleRate);
    this.r = Math.exp((-2 * Math.PI * 8) / sampleRate);
  }

  fill(out: Float32Array, n: number): void {
    const { leak, r, rng } = this;
    let { y, hpIn, hpOut } = this;
    for (let i = 0; i < n; i++) {
      y = leak * y + rng.uniform() * 0.05;
      hpOut = y - hpIn + r * hpOut;
      hpIn = y;
      out[i] = hpOut;
    }
    this.y = y;
    this.hpIn = hpIn;
    this.hpOut = hpOut;
  }
}

/**
 * La marche aléatoire bornée de l'article : v += blanc × pas, bornée à [-1, 1].
 * Elle « colle » aux bornes et accumule de la composante continue : gardée pour la pédagogie.
 */
export class BoundedWalk implements Generator {
  private v = 0;
  step = 0.02;

  constructor(private readonly rng: Rng) {}

  get value(): number {
    return this.v;
  }

  fill(out: Float32Array, n: number): void {
    const rng = this.rng;
    const step = this.step;
    let v = this.v;
    for (let i = 0; i < n; i++) {
      v += rng.uniform() * step;
      if (v > 1) v = 1;
      else if (v < -1) v = -1;
      out[i] = v;
    }
    this.v = v;
  }
}

/**
 * Bruit velours : une impulsion de signe aléatoire par case de temps, à une position aléatoire dans la
 * case. Spectre plat comme le blanc, mais beaucoup plus doux à l'oreille quand la densité est haute ;
 * à faible densité, on entend des gouttes ou des crépitements.
 */
export class VelvetNoise implements Generator {
  private period = 1;
  private pos = 0;
  private next = 0;
  private sign = 1;
  private density = 2000;

  constructor(private readonly rng: Rng, private readonly sampleRate: number) {
    this.setDensity(2000);
    this.plan();
  }

  setDensity(perSecond: number): void {
    const d = Math.min(20000, Math.max(20, perSecond));
    if (d === this.density && this.period > 1) return;
    this.density = d;
    this.period = Math.max(2, Math.round(this.sampleRate / d));
  }

  private plan(): void {
    this.next = Math.floor(this.rng.unit() * this.period);
    this.sign = this.rng.unit() < 0.5 ? -1 : 1;
  }

  fill(out: Float32Array, n: number): void {
    for (let i = 0; i < n; i++) {
      out[i] = this.pos === this.next ? this.sign : 0;
      if (++this.pos >= this.period) {
        this.pos = 0;
        this.plan();
      }
    }
  }
}

/** Un générateur qui fabrique directement ses deux canaux : des sons placés dans l'espace. */
export interface StereoGenerator {
  fillStereo(left: Float32Array, right: Float32Array, n: number): void;
  /**
   * Largeur, comme pour les bruits : 0 = la même chose dans les deux oreilles, au centre ; 1 = des sons
   * décorrélés, étalés de gauche à droite.
   */
  setSpread(spread: number): void;
}

export function isStereo(gen: Generator): gen is Generator & StereoGenerator {
  return typeof (gen as Partial<StereoGenerator>).fillStereo === 'function';
}

/** Nombre maximal de « tocs » graves (grosses gouttes, gros crépitements) en même temps. */
const THUMP_VOICES = 16;

/** Le caractère d'un son fait d'impacts : gouttes de pluie, crépitements de feu. */
export interface ImpactProfile {
  /** Écart de niveau entre le plus petit et le plus gros impact. */
  rangeDb: number;
  /** Fréquences de résonance, du plus gros au plus petit impact. */
  fLow: number;
  fHigh: number;
  /** Nombre de résonances partagées entre fLow et fHigh (un impact se place entre deux voisines). */
  bands: number;
  /** Sélectivité des résonances : plus c'est bas, plus c'est un « tic » et moins un bip. */
  q: number;
  /** Durée de l'impact (constante de temps de la décroissance), en ms. */
  tauMin: number;
  tauSize: number;
  tauRandom: number;
  /** Durées tenues par chaque résonance (ms) : un impact se place entre deux voisines. */
  taus: number[];
  /** Montée de l'impact (ms) : 0 = d'un coup (sec, qui claque), quelques dixièmes = plus doux. */
  attackMs: number;
  /** Petite traîne après chaque impact, comme la résonance de la pièce : durée (ms) et niveau. */
  tailMs: number;
  tailLevel: number;
  /** Écart maximal de place gauche-droite (en angle de panoramique, π/4 = un côté entier). */
  pan: number;
  /** « Toc » grave des plus gros impacts : seuil de taille, fréquences, niveau, durée (ms). */
  thump: { above: number; fLow: number; fHigh: number; level: number; msMin: number; msRandom: number };
  /** Petites rafales : après un impact, probabilité d'en suivre d'autres, combien au plus, écart (ms), taille relative. */
  burst: { chance: number; max: number; gapMin: number; gapRandom: number; scale: number };
}

/** Gouttes de pluie sur une vitre, mesurées sur deux enregistrements. Montée douce, petite traîne. */
export const RAIN_PROFILE: ImpactProfile = {
  rangeDb: 20,
  fLow: 500,
  fHigh: 4000,
  bands: 8,
  q: 2,
  tauMin: 0.4,
  tauSize: 1.2,
  tauRandom: 0.5,
  taus: [0.5, 0.85, 1.35, 2.1],
  attackMs: 0.35,
  tailMs: 22,
  tailLevel: 0.12,
  pan: Math.PI / 10,
  thump: { above: 0.6, fLow: 280, fHigh: 750, level: 0.1, msMin: 2, msRandom: 3 },
  burst: { chance: 0, max: 0, gapMin: 0, gapRandom: 0, scale: 0 },
};

/**
 * Crépitements de feu : secs (aucune montée), très contrastés, plus aigus que des gouttes, parfois en
 * petites rafales (un éclat, puis deux ou trois plus petits), et un « pop » grave pour les gros.
 */
export const FIRE_PROFILE: ImpactProfile = {
  rangeDb: 30,
  fLow: 900,
  fHigh: 7000,
  bands: 8,
  q: 1.4,
  tauMin: 0.15,
  tauSize: 0.7,
  tauRandom: 0.3,
  taus: [0.2, 0.4, 0.75, 1.3],
  attackMs: 0,
  tailMs: 12,
  tailLevel: 0.05,
  pan: Math.PI / 7,
  thump: { above: 0.55, fLow: 140, fHigh: 380, level: 0.35, msMin: 4, msRandom: 8 },
  burst: { chance: 0.35, max: 4, gapMin: 4, gapRandom: 30, scale: 0.45 },
};

/**
 * Des impacts au hasard : gouttes de pluie sur une vitre, ou crépitements de feu, selon le profil.
 * - Les impacts arrivent au hasard (processus de Poisson), jamais à intervalles réguliers : c'est la
 *   régularité qui donne un grésillement électronique.
 * - Chaque impact est un petit coup de bruit qui s'éteint en quelques millisecondes, coloré par une
 *   résonance large. Beaucoup de petits, peu de gros ; un gros est plus fort, plus grave, plus long.
 * - Pour la pluie, chaque goutte monte en un tiers de milliseconde au lieu d'un échantillon, et laisse
 *   une petite traîne : c'est ce qui la rend douce plutôt que craquante.
 * - Chaque oreille reçoit son propre bruit, comme avec deux micros : les impacts sont placés dans
 *   l'espace sans sonner « dans la tête ».
 *
 * Pour ménager la batterie, rien n'est calculé impact par impact. Chaque résonance tient quelques
 * enveloppes qui décroissent chacune à son rythme ; un nouvel impact s'y ajoute, puis s'éteint tout
 * seul. Le coût ne dépend presque pas du nombre d'impacts, et une résonance sans rien à faire ne
 * calcule rien. Tout l'état tient dans des tableaux préalloués : aucune allocation pendant le rendu.
 */
export class RainDrops implements Generator, StereoGenerator {
  private readonly bands: number;
  /** Les durées du profil, puis la traîne. */
  private readonly classes: number;
  // Enveloppes : [bande × durée], gauche et droite, leur décroissance, et la montée (soustraite)
  private readonly envL: Float64Array;
  private readonly envR: Float64Array;
  private readonly fall: Float64Array;
  private readonly lift: Float64Array;
  private readonly atkL: Float64Array;
  private readonly atkR: Float64Array;
  private readonly atkFall: number;
  private readonly logTaus: number[];
  // Résonances (passe-bande, b1 = 0, b2 = -b0), un état par oreille
  private readonly b0: Float64Array;
  private readonly a1: Float64Array;
  private readonly a2: Float64Array;
  private readonly xl1: Float64Array;
  private readonly xl2: Float64Array;
  private readonly yl1: Float64Array;
  private readonly yl2: Float64Array;
  private readonly xr1: Float64Array;
  private readonly xr2: Float64Array;
  private readonly yr1: Float64Array;
  private readonly yr2: Float64Array;
  /** Une résonance dort quand ses enveloppes et son état sont éteints. */
  private readonly awake: Uint8Array;
  // « Tocs » graves : sinusoïdes amorties lancées par une impulsion
  private thumps = 0;
  private readonly c1 = new Float64Array(THUMP_VOICES);
  private readonly c2 = new Float64Array(THUMP_VOICES);
  private readonly kick = new Float64Array(THUMP_VOICES);
  private readonly z1 = new Float64Array(THUMP_VOICES);
  private readonly z2 = new Float64Array(THUMP_VOICES);
  private readonly tl = new Float64Array(THUMP_VOICES);
  private readonly tr = new Float64Array(THUMP_VOICES);
  private readonly tlife = new Int32Array(THUMP_VOICES);
  // Rafale en cours : impacts restants, attente, et ce qu'ils gardent du premier
  private burstLeft = 0;
  private burstWait = 0;
  private burstSize = 0;
  private burstPos = 0;
  private burstPan = 0;
  private density = 2000;
  /** Mélange des deux bruits d'excitation : corrélation gauche-droite = 1 - largeur. */
  private spread = 1;
  private mid = Math.SQRT1_2;
  private side = Math.SQRT1_2;
  private wait: number;
  private readonly scratchL = new Float32Array(128);
  private readonly scratchR = new Float32Array(128);

  constructor(
    private readonly rng: Rng,
    private readonly sampleRate: number,
    private readonly profile: ImpactProfile = RAIN_PROFILE,
  ) {
    const p = profile;
    this.bands = p.bands;
    this.b0 = new Float64Array(p.bands);
    this.a1 = new Float64Array(p.bands);
    this.a2 = new Float64Array(p.bands);
    this.xl1 = new Float64Array(p.bands);
    this.xl2 = new Float64Array(p.bands);
    this.yl1 = new Float64Array(p.bands);
    this.yl2 = new Float64Array(p.bands);
    this.xr1 = new Float64Array(p.bands);
    this.xr2 = new Float64Array(p.bands);
    this.yr1 = new Float64Array(p.bands);
    this.yr2 = new Float64Array(p.bands);
    this.awake = new Uint8Array(p.bands);
    for (let b = 0; b < p.bands; b++) {
      const fc = p.fLow * Math.pow(p.fHigh / p.fLow, b / (p.bands - 1));
      const w0 = (2 * Math.PI * fc) / sampleRate;
      const alpha = Math.sin(w0) / (2 * p.q);
      const norm = 1 / (1 + alpha);
      this.b0[b] = alpha * norm;
      this.a1[b] = -2 * Math.cos(w0) * norm;
      this.a2[b] = (1 - alpha) * norm;
    }
    const taus = [...p.taus, p.tailMs];
    this.classes = taus.length;
    this.envL = new Float64Array(p.bands * this.classes);
    this.envR = new Float64Array(p.bands * this.classes);
    this.atkL = new Float64Array(p.bands);
    this.atkR = new Float64Array(p.bands);
    this.fall = Float64Array.from(taus, (t) => Math.exp(-1 / ((t / 1000) * sampleRate)));
    // La montée : on retranche une enveloppe qui part du même niveau mais s'éteint en attackMs.
    // Chaque durée est compensée pour que le sommet garde le niveau voulu.
    const ta = Math.max(p.attackMs, 1e-6);
    this.atkFall = p.attackMs > 0 ? Math.exp(-1 / ((ta / 1000) * sampleRate)) : 0;
    this.lift = Float64Array.from(taus, (t) => {
      if (p.attackMs <= 0) return 1;
      const tp = (Math.log(t / ta) * ta * t) / (t - ta);
      return 1 / (Math.exp(-tp / t) - Math.exp(-tp / ta));
    });
    this.logTaus = p.taus.map((t) => Math.log(t));
    this.wait = this.interval();
  }

  /** Impacts par seconde, en moyenne. */
  setDensity(perSecond: number): void {
    this.density = Math.min(20000, Math.max(5, perSecond));
  }

  setSpread(spread: number): void {
    this.spread = Math.min(1, Math.max(0, spread));
    this.side = Math.sqrt(this.spread / 2);
    this.mid = Math.sqrt(1 - this.spread / 2);
  }

  /** Temps jusqu'au prochain impact, en échantillons : une loi exponentielle (processus de Poisson). */
  private interval(): number {
    return (-Math.log(1 - this.rng.unit()) * this.sampleRate) / this.density;
  }

  /** Verse une enveloppe dans les résonances b et b + 1 (réparties selon bf), durée c et sa voisine (selon cf). */
  private pour(b: number, bf: number, c: number, cf: number, l: number, r: number): void {
    this.pourBand(b, Math.sqrt(1 - bf), c, cf, l, r);
    this.pourBand(b + 1, Math.sqrt(bf), c, cf, l, r);
  }

  private pourBand(band: number, wb: number, c: number, cf: number, l: number, r: number): void {
    if (wb === 0) return;
    const i0 = band * this.classes + c;
    const a0 = wb * (1 - cf) * this.lift[c];
    this.envL[i0] += l * a0;
    this.envR[i0] += r * a0;
    let a1 = 0;
    if (cf > 0) {
      a1 = wb * cf * this.lift[c + 1];
      this.envL[i0 + 1] += l * a1;
      this.envR[i0 + 1] += r * a1;
    }
    if (this.atkFall > 0) {
      this.atkL[band] += l * (a0 + a1);
      this.atkR[band] += r * (a0 + a1);
    }
    this.awake[band] = 1;
  }

  /** Un impact. `size`, `pos` et `pan` sont tirés au hasard, sauf dans une rafale. */
  private spawn(size = -1, pos = -1, pan = 2): void {
    const rng = this.rng;
    const p = this.profile;
    // Taille entre 0 et 1, surtout petite
    if (size < 0) size = rng.unit() * rng.unit();
    const amp = Math.pow(10, (p.rangeDb * (size - 1)) / 20);
    if (pan > 1) pan = this.spread * (2 * rng.unit() - 1);
    const angle = Math.PI / 4 + pan * p.pan;
    const gl = Math.cos(angle) * Math.SQRT2;
    const gr = Math.sin(angle) * Math.SQRT2;

    // Plus gros, plus grave : une place entre deux résonances voisines
    if (pos < 0) pos = (0.6 * rng.unit() + 0.4 * (1 - size)) * (this.bands - 1);
    const b = Math.min(this.bands - 2, Math.floor(pos));
    const bf = pos - b;
    // Plus gros, plus long : une place entre deux durées voisines
    const tau = p.tauMin + p.tauSize * size + p.tauRandom * rng.unit();
    const lt = Math.log(tau);
    const taus = this.logTaus;
    let c = 0;
    while (c < taus.length - 2 && lt > taus[c + 1]) c++;
    const cf = Math.min(1, Math.max(0, (lt - taus[c]) / (taus[c + 1] - taus[c])));
    this.pour(b, bf, c, cf, amp * gl, amp * gr);
    // La traîne : la dernière classe, plus discrète
    if (p.tailLevel > 0) this.pour(b, bf, this.classes - 1, 0, amp * gl * p.tailLevel, amp * gr * p.tailLevel);

    // Les plus gros impacts font un « toc » grave
    const t = p.thump;
    if (size > t.above && t.level > 0) {
      let v = this.thumps;
      if (v === THUMP_VOICES) {
        v = 0;
        for (let k = 1; k < THUMP_VOICES; k++) if (this.tlife[k] < this.tlife[v]) v = k;
      } else {
        this.thumps++;
      }
      const sr = this.sampleRate;
      const fb = t.fLow + (t.fHigh - t.fLow) * rng.unit();
      const tb = (t.msMin + t.msRandom * rng.unit()) / 1000;
      const r = Math.exp(-1 / (tb * sr));
      const th = (2 * Math.PI * fb) / sr;
      this.c1[v] = 2 * r * Math.cos(th);
      this.c2[v] = -r * r;
      // Une impulsion a·sin(θ) donne une sinusoïde amortie d'amplitude a
      this.kick[v] = amp * t.level * ((size - t.above) / (1 - t.above)) * Math.sin(th);
      this.z1[v] = this.z2[v] = 0;
      this.tl[v] = gl;
      this.tr[v] = gr;
      this.tlife[v] = Math.ceil(6.9 * tb * sr) + 1;
    }

    // Une petite rafale qui suit, parfois (crépitements)
    const burst = p.burst;
    if (burst.chance > 0 && this.burstLeft === 0 && rng.unit() < burst.chance) {
      this.burstLeft = 1 + Math.floor(rng.unit() * burst.max);
      this.burstSize = size * burst.scale;
      this.burstPos = pos;
      this.burstPan = pan;
      this.burstWait = ((burst.gapMin + burst.gapRandom * rng.unit()) / 1000) * this.sampleRate;
    }
  }

  /** Libère un « toc » fini : le dernier prend sa place. */
  private releaseThump(k: number): void {
    const last = --this.thumps;
    if (k === last) return;
    this.c1[k] = this.c1[last];
    this.c2[k] = this.c2[last];
    this.kick[k] = this.kick[last];
    this.z1[k] = this.z1[last];
    this.z2[k] = this.z2[last];
    this.tl[k] = this.tl[last];
    this.tr[k] = this.tr[last];
    this.tlife[k] = this.tlife[last];
  }

  fillStereo(left: Float32Array, right: Float32Array, n: number): void {
    const { rng, envL, envR, fall, atkL, atkR, atkFall, b0, a1, a2, xl1, xl2, yl1, yl2, xr1, xr2, yr1, yr2, awake, bands, classes } = this;
    const { c1, c2, kick, z1, z2, tl, tr, tlife, profile } = this;
    for (let i = 0; i < n; i++) {
      this.wait -= 1;
      while (this.wait <= 0) {
        this.spawn();
        this.wait += this.interval();
      }
      if (this.burstLeft > 0 && --this.burstWait <= 0) {
        this.burstLeft--;
        const jitter = (rng.unit() - 0.5) * 1.5;
        this.spawn(this.burstSize * (0.6 + 0.8 * rng.unit()), Math.min(bands - 1, Math.max(0, this.burstPos + jitter)), this.burstPan);
        this.burstWait = ((profile.burst.gapMin + profile.burst.gapRandom * rng.unit()) / 1000) * this.sampleRate;
      }
      // Un bruit par oreille (corrélés selon la largeur), modulé par les enveloppes de chaque résonance
      const n1 = rng.uniform();
      const n2 = rng.uniform();
      const nl = this.mid * n1 + this.side * n2;
      const nr = this.mid * n1 - this.side * n2;
      let l = 0;
      let r = 0;
      for (let b = 0; b < bands; b++) {
        if (!awake[b]) continue;
        // eL, eR : la somme des enveloppes (positive) ; gL, gR : moins la montée
        let eL = 0;
        let eR = 0;
        const base = b * classes;
        for (let c = 0; c < classes; c++) {
          const el = envL[base + c];
          const er = envR[base + c];
          eL += el;
          eR += er;
          envL[base + c] = el * fall[c];
          envR[base + c] = er * fall[c];
        }
        let gL = eL;
        let gR = eR;
        if (atkFall > 0) {
          gL -= atkL[b];
          gR -= atkR[b];
          atkL[b] *= atkFall;
          atkR[b] *= atkFall;
        }
        const xl = gL * nl;
        const yl = b0[b] * (xl - xl2[b]) - a1[b] * yl1[b] - a2[b] * yl2[b];
        xl2[b] = xl1[b];
        xl1[b] = xl;
        yl2[b] = yl1[b];
        yl1[b] = yl;
        const xr = gR * nr;
        const yr = b0[b] * (xr - xr2[b]) - a1[b] * yr1[b] - a2[b] * yr2[b];
        xr2[b] = xr1[b];
        xr1[b] = xr;
        yr2[b] = yr1[b];
        yr1[b] = yr;
        l += yl;
        r += yr;
        // Enveloppes et résonance éteintes (sous -140 dB) : la bande s'endort, tout remis à zéro
        // (on regarde les enveloppes, pas leur différence avec la montée : au tout début d'un impact, elle vaut zéro)
        if (eL + eR < 1e-7 && Math.abs(yl) + Math.abs(yr) + Math.abs(yl2[b]) + Math.abs(yr2[b]) < 1e-7) {
          awake[b] = 0;
          for (let c = 0; c < classes; c++) envL[base + c] = envR[base + c] = 0;
          atkL[b] = atkR[b] = 0;
          xl1[b] = xl2[b] = yl1[b] = yl2[b] = 0;
          xr1[b] = xr2[b] = yr1[b] = yr2[b] = 0;
        }
      }
      let k = 0;
      while (k < this.thumps) {
        const z = kick[k] + c1[k] * z1[k] + c2[k] * z2[k];
        kick[k] = 0;
        z2[k] = z1[k];
        z1[k] = z;
        l += z * tl[k];
        r += z * tr[k];
        if (--tlife[k] <= 0) {
          this.releaseThump(k);
          continue;
        }
        k++;
      }
      left[i] = l;
      right[i] = r;
    }
  }

  /** Version mono (outil de calibrage) : la somme des deux canaux. */
  fill(out: Float32Array, n: number): void {
    for (let done = 0; done < n; done += 128) {
      const m = Math.min(128, n - done);
      this.fillStereo(this.scratchL, this.scratchR, m);
      for (let i = 0; i < m; i++) out[done + i] = (this.scratchL[i] + this.scratchR[i]) * Math.SQRT1_2;
    }
  }
}

/**
 * Le caractère d'un ronronnement, réglé sur trois enregistrements de chats : 26 à 29 impulsions par
 * seconde, un temps doux 3 à 9 dB sous le temps fort, l'essentiel du son entre 125 Hz et 1 kHz.
 */
export const PURR = {
  /** Résonances (Hz), une par octave, et leur dosage (dB). */
  bands: [70, 140, 280, 560, 1120, 2240],
  levels: [-6, -3, 0, -3, -8, -15],
  q: 1.4,
  /** Impulsions par seconde, au temps fort et au temps doux, et leur écart d'une respiration à l'autre. */
  rateStrong: 26,
  rateSoft: 24.3,
  rateRandom: 0.8,
  /** Irrégularité d'une impulsion à la suivante : écart de temps (part de la période) et de force. */
  jitter: 0.06,
  shimmer: 0.25,
  /** Niveau du temps doux et de la retombée qui le suit, par rapport au temps fort. */
  soft: 0.42,
  gap: 0.12,
  /** Durées (s) : le temps fort, le temps doux, la retombée. Chacune tirée entre son minimum et son maximum. */
  strong: [0.8, 1.15],
  softer: [0.85, 1.45],
  pause: [0.08, 0.13],
  /** Une impulsion (ms) : sa montée, son corps, sa traîne, et le niveau de la traîne. */
  riseMs: 1.5,
  bodyMs: 3,
  tailMs: 14,
  tail: 0.18,
  /** Le « toc » grave de chaque impulsion (le même dans les deux oreilles), jusqu'à cette fréquence. */
  kick: 2.5,
  kickBelow: 300,
  /** Le souffle du chat, entre les impulsions. */
  air: 0.02,
  /** Passe-bas à un pôle sur le tout (Hz) : le son traverse la fourrure. */
  soften: 700,
};

/**
 * Ronronnement de chat.
 * - Des impulsions régulières, environ 25 par seconde : trop lentes pour faire une note, on entend un
 *   roulement.
 * - Chaque respiration a deux temps : un temps fort, puis un temps plus doux, un peu plus lent, où le
 *   souffle ressort davantage, et une courte retombée avant de repartir.
 * - La durée de chaque temps, la cadence et la force des impulsions varient un peu au hasard : le son
 *   ne se répète jamais.
 *
 * Chaque impulsion est un petit coup de bruit, un par oreille, coloré par des résonances d'une octave
 * de large, plus un « toc » grave commun aux deux oreilles : le chat reste au centre, avec un peu
 * d'air autour. Tout l'état tient dans des tableaux préalloués.
 */
export class Purr implements Generator, StereoGenerator {
  private readonly count = PURR.bands.length;
  // Résonances (passe-bande, b1 = 0, b2 = -b0), un état par oreille
  private readonly b0 = new Float64Array(this.count);
  private readonly a1 = new Float64Array(this.count);
  private readonly a2 = new Float64Array(this.count);
  private readonly level = new Float64Array(this.count);
  private readonly thump = new Float64Array(this.count);
  private readonly xl1 = new Float64Array(this.count);
  private readonly xl2 = new Float64Array(this.count);
  private readonly yl1 = new Float64Array(this.count);
  private readonly yl2 = new Float64Array(this.count);
  private readonly xr1 = new Float64Array(this.count);
  private readonly xr2 = new Float64Array(this.count);
  private readonly yr1 = new Float64Array(this.count);
  private readonly yr2 = new Float64Array(this.count);
  // Enveloppe d'une impulsion : un corps court et une traîne, moins la montée
  private body = 0;
  private tail = 0;
  private rise = 0;
  private readonly bodyFall: number;
  private readonly tailFall: number;
  private readonly riseFall: number;
  // Respiration : 0 = temps fort, 1 = temps doux, 2 = retombée
  private phase = 2;
  private phaseLeft = 0;
  private breath = 0;
  private breathTarget = 0;
  private readonly breathUp: number;
  private readonly breathDown: number;
  private rate = PURR.rateStrong;
  private rateTarget = PURR.rateStrong;
  private readonly rateCoef: number;
  private wait = 0;
  private mid = Math.SQRT1_2;
  private side = Math.SQRT1_2;
  private readonly soften: number;
  private lowL = 0;
  private lowR = 0;
  private readonly scratchL = new Float32Array(128);
  private readonly scratchR = new Float32Array(128);

  constructor(
    private readonly rng: Rng,
    private readonly sampleRate: number,
  ) {
    const p = PURR;
    this.soften = Math.exp((-2 * Math.PI * p.soften) / sampleRate);
    for (let b = 0; b < this.count; b++) {
      const w0 = (2 * Math.PI * p.bands[b]) / sampleRate;
      const alpha = Math.sin(w0) / (2 * p.q);
      const norm = 1 / (1 + alpha);
      this.b0[b] = alpha * norm;
      this.a1[b] = -2 * Math.cos(w0) * norm;
      this.a2[b] = (1 - alpha) * norm;
      // Une résonance laisse passer d'autant plus de bruit qu'elle est aiguë : on le compense
      this.level[b] = Math.sqrt(Math.pow(10, p.levels[b] / 10) * (p.bands[0] / p.bands[b]));
      this.thump[b] = p.bands[b] < p.kickBelow ? p.kick : 0;
    }
    const fall = (ms: number) => Math.exp(-1 / ((ms / 1000) * sampleRate));
    this.bodyFall = fall(p.bodyMs);
    this.tailFall = fall(p.tailMs);
    this.riseFall = fall(p.riseMs);
    this.breathUp = 1 - fall(25);
    this.breathDown = 1 - fall(90);
    this.rateCoef = 1 - fall(60);
  }

  setSpread(spread: number): void {
    const s = Math.min(1, Math.max(0, spread));
    this.side = Math.sqrt(s / 2);
    this.mid = Math.sqrt(1 - s / 2);
  }

  /** Le temps suivant de la respiration : sa durée, son niveau, sa cadence. */
  private nextPhase(): void {
    const p = PURR;
    const rng = this.rng;
    this.phase = (this.phase + 1) % 3;
    const range = this.phase === 0 ? p.strong : this.phase === 1 ? p.softer : p.pause;
    this.phaseLeft = (range[0] + (range[1] - range[0]) * rng.unit()) * this.sampleRate;
    if (this.phase === 2) {
      this.breathTarget = p.gap;
      return;
    }
    this.breathTarget = (this.phase === 0 ? 1 : p.soft) * (0.85 + 0.25 * rng.unit());
    this.rateTarget = (this.phase === 0 ? p.rateStrong : p.rateSoft) + p.rateRandom * (2 * rng.unit() - 1);
  }

  fillStereo(left: Float32Array, right: Float32Array, n: number): void {
    const { rng, count, b0, a1, a2, level, thump, xl1, xl2, yl1, yl2, xr1, xr2, yr1, yr2 } = this;
    const { bodyFall, tailFall, riseFall, mid, side } = this;
    const p = PURR;
    for (let i = 0; i < n; i++) {
      if (--this.phaseLeft <= 0) this.nextPhase();
      const target = this.breathTarget;
      this.breath += (target - this.breath) * (target > this.breath ? this.breathUp : this.breathDown);
      this.rate += (this.rateTarget - this.rate) * this.rateCoef;

      let kick = 0;
      if (--this.wait <= 0) {
        const amp = this.breath * (1 - p.shimmer + 2 * p.shimmer * rng.unit());
        this.body += amp;
        this.tail += amp * p.tail;
        this.rise += amp * (1 + p.tail);
        kick = amp;
        this.wait += (this.sampleRate / this.rate) * (1 + p.jitter * (2 * rng.unit() - 1));
      }
      const gate = this.body + this.tail - this.rise;
      this.body *= bodyFall;
      this.tail *= tailFall;
      this.rise *= riseFall;

      // Un bruit par oreille (corrélés selon la largeur), ouvert par l'enveloppe
      const n1 = rng.uniform();
      const n2 = rng.uniform();
      const nl = mid * n1 + side * n2;
      const nr = mid * n1 - side * n2;
      const el = nl * gate;
      const er = nr * gate;
      // Le souffle : le même bruit, en continu, qui suit un peu la respiration
      const air = p.air * (0.7 + 0.3 * this.breath);
      let l = nl * air;
      let r = nr * air;
      for (let b = 0; b < count; b++) {
        const k = kick * thump[b];
        const xl = el + k;
        const yl = b0[b] * (xl - xl2[b]) - a1[b] * yl1[b] - a2[b] * yl2[b];
        xl2[b] = xl1[b];
        xl1[b] = xl;
        yl2[b] = yl1[b];
        yl1[b] = yl;
        const xr = er + k;
        const yr = b0[b] * (xr - xr2[b]) - a1[b] * yr1[b] - a2[b] * yr2[b];
        xr2[b] = xr1[b];
        xr1[b] = xr;
        yr2[b] = yr1[b];
        yr1[b] = yr;
        l += yl * level[b];
        r += yr * level[b];
      }
      this.lowL = l + (this.lowL - l) * this.soften;
      this.lowR = r + (this.lowR - r) * this.soften;
      left[i] = this.lowL;
      right[i] = this.lowR;
    }
  }

  /** Version mono (outil de calibrage) : la somme des deux canaux. */
  fill(out: Float32Array, n: number): void {
    for (let done = 0; done < n; done += 128) {
      const m = Math.min(128, n - done);
      this.fillStereo(this.scratchL, this.scratchR, m);
      for (let i = 0; i < m; i++) out[done + i] = (this.scratchL[i] + this.scratchR[i]) * Math.SQRT1_2;
    }
  }
}

/** Dérivée discrète d'un autre générateur : +6 dB/octave. Blanc dérivé = violet, rose dérivé = bleu. */
export class Differentiator implements Generator {
  private last = 0;

  constructor(private readonly source: Generator) {}

  fill(out: Float32Array, n: number): void {
    this.source.fill(out, n);
    let last = this.last;
    for (let i = 0; i < n; i++) {
      const x = out[i];
      out[i] = x - last;
      last = x;
    }
    this.last = last;
  }
}

/**
 * Mise en forme par FFT : chaque bloc est un spectre au hasard (phases et amplitudes gaussiennes)
 * multiplié par la forme voulue, puis remis dans le temps par FFT inverse. Les blocs se recouvrent
 * de moitié avec une fenêtre racine de Hann : la puissance reste constante, sans aucune cassure.
 * La sortie a une valeur efficace de 1.
 */
export class SpectralNoise implements Generator {
  static readonly SIZE = 4096;
  private readonly fft: Fft;
  private readonly mag: Float64Array;
  private readonly win: Float64Array;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  private readonly tail: Float64Array;
  private readonly block: Float64Array;
  private pos: number;

  constructor(private readonly rng: Rng, sampleRate: number, shape: SpectralShape) {
    const n = SpectralNoise.SIZE;
    const half = n / 2;
    this.fft = new Fft(n);
    this.mag = new Float64Array(half + 1);
    let energy = 0;
    for (let k = 1; k <= half; k++) {
      const m = shape((k * sampleRate) / n);
      this.mag[k] = m;
      energy += k === half ? m * m : 2 * m * m;
    }
    // Variance en sortie de la FFT inverse : Σ E|X_k|² / N², avec E|X_k|² = 2·mag_k² sur tout le
    // spectre (bins miroirs compris), soit 2·energy / N². On la ramène à 1.
    const scale = energy > 0 ? n / Math.sqrt(2 * energy) : 0;
    for (let k = 0; k <= half; k++) this.mag[k] *= scale;
    this.win = new Float64Array(n);
    for (let t = 0; t < n; t++) this.win[t] = Math.sin((Math.PI * t) / n);
    this.re = new Float64Array(n);
    this.im = new Float64Array(n);
    this.tail = new Float64Array(half);
    this.block = new Float64Array(half);
    this.pos = half;
  }

  private synthesize(): void {
    const n = SpectralNoise.SIZE;
    const half = n / 2;
    const { re, im, mag, rng, win, tail, block } = this;
    re[0] = 0;
    im[0] = 0;
    for (let k = 1; k < half; k++) {
      const a = mag[k];
      const x = a * rng.gauss();
      const y = a * rng.gauss();
      re[k] = x;
      im[k] = y;
      re[n - k] = x;
      im[n - k] = -y;
    }
    re[half] = mag[half] * rng.gauss() * Math.SQRT2;
    im[half] = 0;
    this.fft.transform(re, im, true);
    for (let t = 0; t < half; t++) {
      block[t] = tail[t] + win[t] * re[t];
      tail[t] = win[t + half] * re[t + half];
    }
    this.pos = 0;
  }

  fill(out: Float32Array, n: number): void {
    const half = SpectralNoise.SIZE / 2;
    for (let i = 0; i < n; i++) {
      if (this.pos === half) this.synthesize();
      out[i] = this.block[this.pos++];
    }
  }
}

/** Sinusoïde pure, pour les leçons (440 Hz, somme de sinusoïdes, anti-bruit, etc.). */
export class Tone implements Generator {
  private phase = 0;
  private inc = 0;
  private targetInc = 0;
  private readonly glide: number;

  constructor(private readonly sampleRate: number, freq: number, phase = 0) {
    this.phase = phase;
    this.inc = this.targetInc = (2 * Math.PI * freq) / sampleRate;
    this.glide = 1 - Math.exp(-1 / (0.03 * sampleRate));
  }

  setFrequency(freq: number): void {
    this.targetInc = (2 * Math.PI * freq) / this.sampleRate;
  }

  fill(out: Float32Array, n: number): void {
    // Glissement doux de la fréquence, sans saut de phase
    let phase = this.phase;
    let inc = this.inc;
    const target = this.targetInc;
    const glide = this.glide;
    for (let i = 0; i < n; i++) {
      out[i] = Math.sin(phase);
      inc += (target - inc) * glide;
      phase += inc;
      if (phase > 2 * Math.PI) phase -= 2 * Math.PI;
    }
    this.phase = phase;
    this.inc = inc;
  }
}

export interface MessageBitmap {
  /** Pixels ligne par ligne, la ligne 0 en haut (fréquence la plus aiguë). */
  pixels: ArrayLike<number>;
  rows: number;
  cols: number;
}

/**
 * Message caché dans le spectrogramme : chaque ligne de l'image est une bande de fréquences faite de
 * plusieurs sinusoïdes proches ; chaque colonne dure `columnMs`. À l'oreille, un souffle.
 */
export class SpectrogramMessage implements Generator {
  private readonly oscCount: number;
  private readonly cosInc: Float64Array;
  private readonly sinInc: Float64Array;
  private readonly c: Float64Array;
  private readonly s: Float64Array;
  private readonly bandAmp: Float64Array;
  private readonly pixels: Uint8Array;
  private readonly rows: number;
  private readonly cols: number;
  private readonly perBand: number;
  private readonly samplesPerColumn: number;
  private readonly smoothing: number;
  private sampleInColumn = 0;
  private column = 0;
  private readonly norm: number;

  constructor(
    sampleRate: number,
    bitmap: MessageBitmap,
    columnMs: number,
    fLow: number,
    fHigh: number,
  ) {
    this.rows = Math.max(1, bitmap.rows);
    this.cols = Math.max(1, bitmap.cols);
    this.pixels = Uint8Array.from(bitmap.pixels as ArrayLike<number>);
    const nyquistSafe = Math.min(fHigh, sampleRate * 0.45);
    const bandWidth = (nyquistSafe - fLow) / this.rows;
    this.perBand = Math.max(2, Math.min(24, Math.round(bandWidth / 40)));
    this.oscCount = this.rows * this.perBand;
    this.cosInc = new Float64Array(this.oscCount);
    this.sinInc = new Float64Array(this.oscCount);
    this.c = new Float64Array(this.oscCount);
    this.s = new Float64Array(this.oscCount);
    this.bandAmp = new Float64Array(this.rows);
    for (let r = 0; r < this.rows; r++) {
      const base = fLow + (this.rows - 1 - r) * bandWidth;
      for (let o = 0; o < this.perBand; o++) {
        const k = r * this.perBand + o;
        const f = base + ((o + 0.5) * bandWidth * 0.9) / this.perBand;
        const w = (2 * Math.PI * f) / sampleRate;
        this.cosInc[k] = Math.cos(w);
        this.sinInc[k] = Math.sin(w);
        // Phases de Newman : évite que toutes les sinusoïdes culminent en même temps
        const phase = (Math.PI * k * k) / this.oscCount;
        this.c[k] = Math.cos(phase);
        this.s[k] = Math.sin(phase);
      }
    }
    this.samplesPerColumn = Math.max(1, Math.round((sampleRate * columnMs) / 1000));
    this.smoothing = 1 - Math.exp(-1 / (0.004 * sampleRate));
    this.norm = 1 / Math.sqrt(this.perBand * Math.max(1, this.rows / 2));
  }

  fill(out: Float32Array, n: number): void {
    const { rows, perBand, c, s, cosInc, sinInc, bandAmp, pixels, cols, smoothing, norm } = this;
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let r = 0; r < rows; r++) {
        const target = pixels[r * cols + this.column] ? 1 : 0;
        bandAmp[r] += (target - bandAmp[r]) * smoothing;
        const amp = bandAmp[r];
        const start = r * perBand;
        const end = start + perBand;
        let band = 0;
        for (let k = start; k < end; k++) {
          const ck = c[k] * cosInc[k] - s[k] * sinInc[k];
          s[k] = c[k] * sinInc[k] + s[k] * cosInc[k];
          c[k] = ck;
          band += s[k];
        }
        if (amp > 1e-4) acc += amp * band;
      }
      out[i] = acc * norm;
      if (++this.sampleInColumn >= this.samplesPerColumn) {
        this.sampleInColumn = 0;
        this.column = (this.column + 1) % cols;
        // Les oscillateurs récursifs dérivent lentement : on les renormalise à chaque colonne
        for (let k = 0; k < c.length; k++) {
          const m = 1 / Math.sqrt(c[k] * c[k] + s[k] * s[k]);
          c[k] *= m;
          s[k] *= m;
        }
      }
    }
  }
}
