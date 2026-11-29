/**
 * Formes spectrales (amplitude en fonction de la fréquence, en Hz) pour la synthèse par FFT,
 * et courbes de perception : ISO 226:2003 et pondération A.
 */

export type SpectralShape = (f: number) => number;

/** En dessous de cette fréquence, on redescend doucement au lieu de monter vers l'infini. */
const LOW_CORNER = 16;

function lowRolloff(f: number, atCorner: number): number {
  return f >= LOW_CORNER ? atCorner : atCorner * (f / LOW_CORNER);
}

export const shapes = {
  white: (f: number) => (f <= 0 ? 0 : 1),
  pink: (f: number) => (f <= 0 ? 0 : lowRolloff(f, 1 / Math.sqrt(Math.max(f, LOW_CORNER)))),
  brown: (f: number) => (f <= 0 ? 0 : lowRolloff(f, 1 / Math.max(f, LOW_CORNER))),
  blue: (f: number) => (f <= 0 ? 0 : Math.sqrt(f)),
  violet: (f: number) => (f <= 0 ? 0 : f),
  /**
   * Vert, au sens de Wisniewski (« le bruit de fond du monde ») : un rose avec plus d'énergie
   * vers 500 Hz. Bosse de +9 dB, large d'environ une octave de part et d'autre.
   */
  green: (f: number) => {
    if (f <= 0) return 0;
    const octaves = Math.log2(Math.max(f, LOW_CORNER) / 500);
    return lowRolloff(f, dbToGain(9 * Math.exp(-(octaves * octaves) / 2)) / Math.sqrt(Math.max(f, LOW_CORNER)));
  },
  /**
   * Noir, au sens « 1/f^β avec β > 2 » : ici 1/f³ (−9 dB par octave), un grondement plus sourd que le
   * brun. Coupé sous 25 Hz, sinon toute l'énergie partirait dans l'inaudible.
   */
  black: (f: number) => {
    if (f <= 0) return 0;
    const g = Math.pow(Math.max(f, 25), -1.5);
    return f >= 25 ? g : g * Math.pow(f / 25, 2);
  },
  greyIso226: (f: number) => (f <= 0 ? 0 : lowRolloff(f, dbToGain(greyGainIso226(Math.max(f, LOW_CORNER))))),
  greyAWeighting: (f: number) =>
    f <= 0 ? 0 : lowRolloff(f, dbToGain(highTaper(f, clampGrey(-aWeightingDb(Math.min(Math.max(f, LOW_CORNER), TAPER_START)))))),
} satisfies Record<string, SpectralShape>;

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Le gris parfait monterait de +60 dB à 20 Hz : on borne le relèvement pour qu'il reste écoutable
 * (et ne mange pas toute la marge), comme le font la plupart des générateurs.
 */
const GREY_MIN_DB = -10;
const GREY_MAX_DB = 20;

function clampGrey(db: number): number {
  return Math.min(GREY_MAX_DB, Math.max(GREY_MIN_DB, db));
}

/**
 * Au-delà de 12,5 kHz (fin de la table ISO 226), l'audition adulte devient très variable : plutôt que
 * de pousser de l'énergie là où presque personne n'entend, on ramène le relèvement à 0 dB vers 16 kHz.
 */
const TAPER_START = 12500;
const TAPER_END = 16000;

function highTaper(f: number, db: number): number {
  if (f <= TAPER_START) return db;
  const t = Math.min(1, Math.log2(f / TAPER_START) / Math.log2(TAPER_END / TAPER_START));
  return db * (1 - t);
}

/** Pondération A (CEI 61672), en dB. 0 dB à 1 kHz. */
export function aWeightingDb(f: number): number {
  const f2 = f * f;
  const ra =
    (12194 ** 2 * f2 * f2) /
    ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return 20 * Math.log10(ra) + 2.0;
}

/** Table ISO 226:2003 : f (Hz), αf, Lu (dB), Tf (dB). */
const ISO226: ReadonlyArray<readonly [number, number, number, number]> = [
  [20, 0.532, -31.6, 78.5],
  [25, 0.506, -27.2, 68.7],
  [31.5, 0.48, -23.0, 59.5],
  [40, 0.455, -19.1, 51.1],
  [50, 0.432, -15.9, 44.0],
  [63, 0.409, -13.0, 37.5],
  [80, 0.387, -10.3, 31.5],
  [100, 0.367, -8.1, 26.5],
  [125, 0.349, -6.2, 22.1],
  [160, 0.33, -4.5, 17.9],
  [200, 0.315, -3.1, 14.4],
  [250, 0.301, -2.0, 11.4],
  [315, 0.288, -1.1, 8.6],
  [400, 0.276, -0.4, 6.2],
  [500, 0.267, 0.0, 4.4],
  [630, 0.259, 0.3, 3.0],
  [800, 0.253, 0.5, 2.2],
  [1000, 0.25, 0.0, 2.4],
  [1250, 0.246, -2.7, 3.5],
  [1600, 0.244, -4.1, 1.7],
  [2000, 0.243, -1.0, -1.3],
  [2500, 0.243, 1.7, -4.2],
  [3150, 0.243, 2.5, -6.0],
  [4000, 0.242, 1.2, -5.4],
  [5000, 0.242, -2.1, -1.5],
  [6300, 0.245, -7.1, 6.0],
  [8000, 0.254, -11.2, 12.6],
  [10000, 0.271, -10.7, 13.9],
  [12500, 0.301, -3.1, 12.3],
];

/** Niveau de pression (dB SPL) d'un son pur perçu à `phon` phones, aux fréquences de la table. */
function iso226Level(index: number, phon: number): number {
  const [, af, lu, tf] = ISO226[index];
  const a =
    4.47e-3 * (Math.pow(10, 0.025 * phon) - 1.15) + Math.pow(0.4 * Math.pow(10, (tf + lu) / 10 - 9), af);
  return (10 / af) * Math.log10(a) - lu + 94;
}

/**
 * Courbe d'égale sonie ISO 226 à `phon` phones, interpolée en log(f).
 * Hors de la table (sous 20 Hz, au-dessus de 12,5 kHz), on prolonge la valeur du bord.
 */
export function equalLoudnessDb(f: number, phon = 40): number {
  if (f <= ISO226[0][0]) return iso226Level(0, phon);
  const last = ISO226.length - 1;
  if (f >= ISO226[last][0]) return iso226Level(last, phon);
  let i = 0;
  while (ISO226[i + 1][0] < f) i++;
  const f0 = ISO226[i][0];
  const f1 = ISO226[i + 1][0];
  const t = Math.log(f / f0) / Math.log(f1 / f0);
  return iso226Level(i, phon) * (1 - t) + iso226Level(i + 1, phon) * t;
}

/** Relèvement du bruit gris (dB) : la courbe d'égale sonie à 40 phones, ramenée à 0 dB à 1 kHz. */
export function greyGainIso226(f: number): number {
  return highTaper(f, clampGrey(equalLoudnessDb(f, 40) - 40));
}
