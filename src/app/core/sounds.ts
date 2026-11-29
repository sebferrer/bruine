import { FilterMode, LayerSpec, NOISE_COLORS, NoiseColor } from '../../dsp/types';

/**
 * Le catalogue des sons. Les textes (noms, images, explications) sont dans les traductions
 * (src/app/i18n) : ici, seulement ce qui ne dépend pas de la langue.
 */
export interface ColorInfo {
  id: NoiseColor;
  /** Teinte du cercle. */
  hue: string;
  /** Exposant de la texture 2D (amplitude ∝ f^exposant) : le grain du cercle suit la couleur du bruit. */
  grain: number;
}

export const COLORS: Record<NoiseColor, ColorInfo> = {
  white: { id: 'white', hue: '#f1eee8', grain: 0 },
  pink: { id: 'pink', hue: '#f2a2b3', grain: -0.95 },
  brown: { id: 'brown', hue: '#a9693f', grain: -1.7 },
  black: { id: 'black', hue: '#35302d', grain: -2.3 },
  green: { id: 'green', hue: '#86b07e', grain: -0.7 },
  grey: { id: 'grey', hue: '#a9a8a4', grain: -0.35 },
  blue: { id: 'blue', hue: '#4f86e3', grain: 0.55 },
  violet: { id: 'violet', hue: '#8e64d6', grain: 1.1 },
  velvet: { id: 'velvet', hue: '#8f3d5e', grain: 0.25 },
};

/**
 * Couleur de tracé (spectres) pour une couleur de bruit. Le blanc prend la couleur du texte : sa teinte
 * crème disparaîtrait sur le fond clair. Le noir, lui, disparaîtrait sur le fond sombre.
 */
export function traceColor(color: NoiseColor): string {
  return color === 'white' || color === 'black' ? 'ink' : COLORS[color].hue;
}

/** Variantes de chaque couleur, dans l'ordre d'affichage (identifiants de src/dsp/catalog.ts). */
export const VARIANTS: Record<NoiseColor, string[]> = {
  white: ['uniform', 'gauss'],
  pink: ['kellet', 'kellet-eco', 'voss', 'fft'],
  brown: ['leaky', 'walk', 'fft'],
  black: ['fft'],
  green: ['fft'],
  grey: ['iso226', 'aweight'],
  blue: ['diff', 'fft'],
  violet: ['diff', 'fft'],
  velvet: ['sparse', 'drops'],
};

export function defaultVariant(color: NoiseColor): string {
  return VARIANTS[color][0];
}

export interface Sound {
  id: string;
  kind: 'color' | 'ambiance' | 'mine';
  layers: LayerSpec[];
  /** Pour une couleur : laquelle. */
  color?: NoiseColor;
  /** Pour un mélange à soi : le nom donné. */
  name?: string;
}

function noise(id: string, color: NoiseColor, gain: number, extra: Partial<LayerSpec> = {}): LayerSpec {
  const { source, ...rest } = extra;
  return { id, source: source ?? { kind: 'noise', color, variant: defaultVariant(color) }, gain, ...rest };
}

/** Une couche de gouttes de pluie (variante du velours), `density` gouttes par seconde. */
function drops(id: string, density: number, gain: number, extra: Partial<LayerSpec> = {}): LayerSpec {
  return noise(id, 'velvet', gain, { source: { kind: 'noise', color: 'velvet', variant: 'drops', velvetDensity: density }, ...extra });
}

const lp = (freq: number, mode?: FilterMode) => ({ on: true, freq, mode });
const hp = (freq: number, mode?: FilterMode) => ({ on: true, freq, mode });

export const COLOR_SOUNDS: Sound[] = NOISE_COLORS.map((c) => ({
  id: `couleur-${c}`,
  kind: 'color',
  color: c,
  layers: [noise(`couleur-${c}`, c, 1)],
}));

/** Coupures du « duvet », trouvées en comparant le spectre du moteur à celui de la vidéo. */
const DUVET_HP = 215;
const DUVET_LP = 5200;
const DUVET_TILT = -0.5;

/** Ambiances prêtes à l'emploi : des mélanges de couches, comme on en ferait dans l'atelier. */
export const AMBIANCES: Sound[] = [
  {
    // Reproduit le « bruit blanc » d'une vidéo de 10 heures : en fait un bruit brun dont on a coupé l'extrême
    // grave et adouci les aigus, à 12 dB par octave des deux côtés. Spectre mesuré : écart moyen de 0,8 dB.
    id: 'duvet',
    kind: 'ambiance',
    layers: [
      noise('duvet-brun', 'brown', 1, { highpass: hp(DUVET_HP, 'svf12'), lowpass: lp(DUVET_LP, 'svf12'), tilt: DUVET_TILT }),
    ],
  },
  {
    id: 'bruine',
    kind: 'ambiance',
    layers: [
      noise('bruine-rose', 'pink', 0.75, { highpass: hp(450), lowpass: lp(9000) }),
      noise('bruine-blanc', 'white', 0.22, { highpass: hp(4200), swell: 0.25 }),
      noise('bruine-brun', 'brown', 0.35, { lowpass: lp(320) }),
    ],
  },
  {
    // Réglée sur deux enregistrements de pluie sur une vitre : même spectre (à 1 ou 2 dB près par octave),
    // à peu près autant de gouttes qui ressortent du rideau (17 par seconde contre 12 à 14), et qui
    // ressortent d'autant (7 dB en médiane, 14 au plus)
    id: 'pluie',
    kind: 'ambiance',
    layers: [
      // Le rideau de pluie : un souffle doux, qui varie à peine
      noise('pluie-rideau', 'pink', 0.75, { highpass: hp(120, 'svf12'), lowpass: lp(3500, 'svf12'), swell: 0.15 }),
      // Des milliers de petites gouttes sur la vitre, qu'on ne distingue pas une à une
      drops('pluie-gouttes', 3000, 0.36, { lowpass: lp(5000, 'svf12') }),
      // Et de temps en temps, une goutte plus grosse
      drops('pluie-grosses', 15, 0.4),
    ],
  },
  {
    id: 'cabine',
    kind: 'ambiance',
    layers: [
      noise('cabine-brun', 'brown', 0.95, { lowpass: lp(900), highpass: hp(28) }),
      noise('cabine-rose', 'pink', 0.38, { lowpass: lp(2200) }),
    ],
  },
  {
    id: 'ventilateur',
    kind: 'ambiance',
    layers: [
      noise('ventilo-rose', 'pink', 0.85, { highpass: hp(140), lowpass: lp(1700) }),
      noise('ventilo-brun', 'brown', 0.3, { lowpass: lp(240) }),
    ],
  },
  {
    id: 'ressac',
    kind: 'ambiance',
    layers: [
      noise('ressac-brun', 'brown', 0.9, { lowpass: lp(650), swell: 0.85 }),
      noise('ressac-rose', 'pink', 0.4, { highpass: hp(300), lowpass: lp(4200), swell: 0.7 }),
    ],
  },
  {
    id: 'vent',
    kind: 'ambiance',
    layers: [
      noise('vent-rose', 'pink', 0.8, { highpass: hp(260), lowpass: lp(1400), swell: 0.9, tilt: -1 }),
      noise('vent-brun', 'brown', 0.45, { swell: 0.6 }),
    ],
  },
  {
    id: 'torrent',
    kind: 'ambiance',
    layers: [
      noise('torrent-blanc', 'white', 0.45, { highpass: hp(400), lowpass: lp(7000) }),
      noise('torrent-rose', 'pink', 0.6),
      noise('torrent-brun', 'brown', 0.3, { lowpass: lp(500) }),
    ],
  },
  {
    id: 'orage',
    kind: 'ambiance',
    layers: [
      noise('orage-noir', 'black', 0.8, { swell: 0.9 }),
      noise('orage-brun', 'brown', 0.5, { lowpass: lp(260), swell: 0.7 }),
      noise('orage-rose', 'pink', 0.15, { lowpass: lp(800) }),
    ],
  },
];

export interface DiscPart {
  color: NoiseColor;
  weight: number;
  /** Correction du grain de la texture selon les filtres de la couche (négatif : plus flou). */
  grain: number;
  /** Houle de la couche, dessinée en bandes lentes. */
  swell: number;
}

/**
 * Ce qu'il faut pour dessiner le cercle d'un son : ses couleurs, leur poids, et un grain qui tient compte
 * des filtres (un passe-bas grossit le grain, un passe-haut l'affine), pour que deux ambiances aux mêmes
 * couleurs ne se ressemblent pas.
 */
export function layerColors(layers: LayerSpec[]): DiscPart[] {
  return layers
    .filter((l) => l.source.kind === 'noise' && !l.muted)
    .map((l) => {
      let grain = 0;
      if (l.lowpass?.on) grain -= Math.min(1.1, Math.max(0, Math.log2(9000 / l.lowpass.freq) * 0.17));
      if (l.highpass?.on) grain += Math.min(0.8, Math.max(0, Math.log2(l.highpass.freq / 60) * 0.11));
      grain += (l.tilt ?? 0) * 0.12;
      return {
        color: (l.source as { color: NoiseColor }).color,
        weight: Math.max(0.05, l.gain),
        grain: Math.round(grain * 10) / 10,
        swell: l.swell ?? 0,
      };
    });
}
