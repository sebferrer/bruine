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

/** Nombre maximal de vibrations de vitre (grosses gouttes) en même temps. */
const THUMP_VOICES = 16;

/** Réglages des gouttes, mesurés sur des enregistrements de pluie sur une vitre. */
const DROP = {
  /** Écart de niveau entre la plus petite et la plus grosse goutte. */
  rangeDb: 20,
  /** Fréquences de résonance, de la plus grosse à la plus petite goutte. */
  fLow: 500,
  fHigh: 4000,
  /** Nombre de résonances partagées entre fLow et fHigh (une goutte se place entre deux voisines). */
  bands: 8,
  /** Sélectivité des résonances : large, un « tic » plutôt qu'un bip. */
  q: 2,
  /** Durée de l'impact (constante de temps), en ms : environ 3 ms à -10 dB, comme une vraie goutte. */
  tauMin: 0.4,
  tauSize: 1.2,
  tauRandom: 0.5,
  /** Durées d'impact tenues par chaque bande (ms) : une goutte se place entre deux voisines. */
  taus: [0.5, 0.85, 1.35, 2.1],
  /** Écart maximal de place gauche-droite (en angle de panoramique, π/4 = un côté entier). */
  pan: Math.PI / 10,
};

/**
 * Gouttes de pluie sur une vitre.
 * - Chaque goutte est un petit coup de bruit qui s'éteint en quelques millisecondes, coloré par une
 *   résonance large : un « tic », pas un bip.
 * - Les gouttes arrivent au hasard (processus de Poisson), jamais à intervalles réguliers : c'est la
 *   régularité qui donne un grésillement électronique.
 * - Beaucoup de petites gouttes, peu de grosses. Une grosse goutte sonne plus fort, plus grave, plus
 *   longtemps, et fait à peine vibrer la vitre.
 * - Chaque oreille reçoit son propre bruit, comme avec deux micros : les gouttes sont placées dans
 *   l'espace sans sonner « dans la tête ».
 *
 * Pour ménager la batterie, rien n'est calculé goutte par goutte. Chaque résonance tient quelques
 * enveloppes qui décroissent chacune à son rythme ; une nouvelle goutte s'y ajoute, puis s'éteint toute
 * seule. Le coût ne dépend pas du nombre de gouttes, et une résonance sans rien à faire ne calcule rien.
 * Tout l'état tient dans des tableaux préalloués : aucune allocation pendant le rendu.
 */
export class RainDrops implements Generator, StereoGenerator {
  private readonly bands = DROP.bands;
  private readonly classes = DROP.taus.length;
  // Enveloppes : [bande × durée], gauche et droite, et leur décroissance par échantillon
  private readonly envL: Float64Array;
  private readonly envR: Float64Array;
  private readonly fall: Float64Array;
  private readonly logTaus: number[];
  // Résonances (passe-bande, b1 = 0, b2 = -b0), un état par oreille
  private readonly b0 = new Float64Array(DROP.bands);
  private readonly a1 = new Float64Array(DROP.bands);
  private readonly a2 = new Float64Array(DROP.bands);
  private readonly xl1 = new Float64Array(DROP.bands);
  private readonly xl2 = new Float64Array(DROP.bands);
  private readonly yl1 = new Float64Array(DROP.bands);
  private readonly yl2 = new Float64Array(DROP.bands);
  private readonly xr1 = new Float64Array(DROP.bands);
  private readonly xr2 = new Float64Array(DROP.bands);
  private readonly yr1 = new Float64Array(DROP.bands);
  private readonly yr2 = new Float64Array(DROP.bands);
  /** Une résonance dort quand ses enveloppes et son état sont éteints. */
  private readonly awake = new Uint8Array(DROP.bands);
  // Vibrations de vitre : sinusoïdes amorties lancées par une impulsion
  private thumps = 0;
  private readonly c1 = new Float64Array(THUMP_VOICES);
  private readonly c2 = new Float64Array(THUMP_VOICES);
  private readonly kick = new Float64Array(THUMP_VOICES);
  private readonly z1 = new Float64Array(THUMP_VOICES);
  private readonly z2 = new Float64Array(THUMP_VOICES);
  private readonly tl = new Float64Array(THUMP_VOICES);
  private readonly tr = new Float64Array(THUMP_VOICES);
  private readonly tlife = new Int32Array(THUMP_VOICES);
  private density = 2000;
  /** Mélange des deux bruits d'excitation : corrélation gauche-droite = 1 - largeur. */
  private spread = 1;
  private mid = Math.SQRT1_2;
  private side = Math.SQRT1_2;
  private wait: number;
  private readonly scratchL = new Float32Array(128);
  private readonly scratchR = new Float32Array(128);

  constructor(private readonly rng: Rng, private readonly sampleRate: number) {
    for (let b = 0; b < this.bands; b++) {
      const fc = DROP.fLow * Math.pow(DROP.fHigh / DROP.fLow, b / (this.bands - 1));
      const w0 = (2 * Math.PI * fc) / sampleRate;
      const alpha = Math.sin(w0) / (2 * DROP.q);
      const norm = 1 / (1 + alpha);
      this.b0[b] = alpha * norm;
      this.a1[b] = -2 * Math.cos(w0) * norm;
      this.a2[b] = (1 - alpha) * norm;
    }
    this.envL = new Float64Array(this.bands * this.classes);
    this.envR = new Float64Array(this.bands * this.classes);
    this.fall = Float64Array.from(DROP.taus, (t) => Math.exp(-1 / ((t / 1000) * sampleRate)));
    this.logTaus = DROP.taus.map((t) => Math.log(t));
    this.wait = this.interval();
  }

  /** Gouttes par seconde, en moyenne. */
  setDensity(perSecond: number): void {
    this.density = Math.min(20000, Math.max(5, perSecond));
  }

  setSpread(spread: number): void {
    this.spread = Math.min(1, Math.max(0, spread));
    this.side = Math.sqrt(this.spread / 2);
    this.mid = Math.sqrt(1 - this.spread / 2);
  }

  /** Temps jusqu'à la prochaine goutte, en échantillons : une loi exponentielle (processus de Poisson). */
  private interval(): number {
    return (-Math.log(1 - this.rng.unit()) * this.sampleRate) / this.density;
  }

  private spawn(): void {
    const rng = this.rng;
    // Taille entre 0 et 1, surtout petite
    const size = rng.unit() * rng.unit();
    const amp = Math.pow(10, (DROP.rangeDb * (size - 1)) / 20);
    // Place dans l'espace, à puissance constante
    const angle = Math.PI / 4 + this.spread * DROP.pan * (2 * rng.unit() - 1);
    const gl = Math.cos(angle) * Math.SQRT2;
    const gr = Math.sin(angle) * Math.SQRT2;

    // Plus grosse, plus grave : une place entre deux résonances voisines
    const pos = (0.6 * rng.unit() + 0.4 * (1 - size)) * (this.bands - 1);
    const b = Math.min(this.bands - 2, Math.floor(pos));
    const bf = pos - b;
    // Plus grosse, plus longue : une place entre deux durées voisines
    const tau = DROP.tauMin + DROP.tauSize * size + DROP.tauRandom * rng.unit();
    const lt = Math.log(tau);
    const taus = this.logTaus;
    let c = 0;
    while (c < this.classes - 2 && lt > taus[c + 1]) c++;
    const cf = Math.min(1, Math.max(0, (lt - taus[c]) / (taus[c + 1] - taus[c])));

    const C = this.classes;
    const wb0 = Math.sqrt(1 - bf);
    const wb1 = Math.sqrt(bf);
    const i00 = b * C + c;
    const i10 = (b + 1) * C + c;
    const l0 = amp * gl;
    const r0 = amp * gr;
    this.envL[i00] += l0 * wb0 * (1 - cf);
    this.envL[i00 + 1] += l0 * wb0 * cf;
    this.envL[i10] += l0 * wb1 * (1 - cf);
    this.envL[i10 + 1] += l0 * wb1 * cf;
    this.envR[i00] += r0 * wb0 * (1 - cf);
    this.envR[i00 + 1] += r0 * wb0 * cf;
    this.envR[i10] += r0 * wb1 * (1 - cf);
    this.envR[i10 + 1] += r0 * wb1 * cf;
    this.awake[b] = 1;
    this.awake[b + 1] = 1;

    // Les plus grosses gouttes font à peine vibrer la vitre, entre 280 et 750 Hz
    if (size > 0.6) {
      let v = this.thumps;
      if (v === THUMP_VOICES) {
        v = 0;
        for (let k = 1; k < THUMP_VOICES; k++) if (this.tlife[k] < this.tlife[v]) v = k;
      } else {
        this.thumps++;
      }
      const sr = this.sampleRate;
      const fb = 280 + 470 * rng.unit();
      const tb = (2 + 3 * rng.unit()) / 1000;
      const r = Math.exp(-1 / (tb * sr));
      const th = (2 * Math.PI * fb) / sr;
      this.c1[v] = 2 * r * Math.cos(th);
      this.c2[v] = -r * r;
      // Une impulsion a·sin(θ) donne une sinusoïde amortie d'amplitude a
      this.kick[v] = amp * 0.1 * ((size - 0.6) / 0.4) * Math.sin(th);
      this.z1[v] = this.z2[v] = 0;
      this.tl[v] = gl;
      this.tr[v] = gr;
      this.tlife[v] = Math.ceil(6.9 * tb * sr) + 1;
    }
  }

  /** Libère une vibration finie : la dernière prend sa place. */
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
    const { rng, envL, envR, fall, b0, a1, a2, xl1, xl2, yl1, yl2, xr1, xr2, yr1, yr2, awake, bands, classes } = this;
    const { c1, c2, kick, z1, z2, tl, tr, tlife } = this;
    for (let i = 0; i < n; i++) {
      this.wait -= 1;
      while (this.wait <= 0) {
        this.spawn();
        this.wait += this.interval();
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
        let gL = 0;
        let gR = 0;
        const base = b * classes;
        for (let c = 0; c < classes; c++) {
          const el = envL[base + c];
          const er = envR[base + c];
          gL += el;
          gR += er;
          envL[base + c] = el * fall[c];
          envR[base + c] = er * fall[c];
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
        if (gL + gR < 1e-7 && Math.abs(yl) + Math.abs(yr) + Math.abs(yl2[b]) + Math.abs(yr2[b]) < 1e-7) {
          awake[b] = 0;
          for (let c = 0; c < classes; c++) envL[base + c] = envR[base + c] = 0;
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
