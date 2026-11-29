import { LayerSpec, NoiseColor } from '../../dsp/types';

/** Tout ce qui s'affiche d'une couleur de bruit. */
export interface ColorInfo {
  id: NoiseColor;
  name: string;
  /** L'image qu'on en donne dans l'article et la conférence. */
  image: string;
  /** Teinte du cercle. */
  hue: string;
  /** Exposant de la texture 2D (amplitude ∝ f^exposant) : le grain du cercle suit la couleur du bruit. */
  grain: number;
  slope: string;
  lesson: string;
}

export const COLORS: Record<NoiseColor, ColorInfo> = {
  white: {
    id: 'white',
    name: 'blanc',
    image: 'la télé qui neige',
    hue: '#f1eee8',
    grain: 0,
    slope: '0 dB par octave',
    lesson: 'bruit-blanc',
  },
  pink: {
    id: 'pink',
    name: 'rose',
    image: 'la mer calme',
    hue: '#f2a2b3',
    grain: -0.95,
    slope: '-3 dB par octave',
    lesson: 'bruit-rose',
  },
  brown: {
    id: 'brown',
    name: 'brun',
    image: 'un orage au loin',
    hue: '#a9693f',
    grain: -1.7,
    slope: '-6 dB par octave',
    lesson: 'autres-couleurs',
  },
  blue: {
    id: 'blue',
    name: 'bleu',
    image: 'un jet de vapeur',
    hue: '#4f86e3',
    grain: 0.55,
    slope: '+3 dB par octave',
    lesson: 'autres-couleurs',
  },
  violet: {
    id: 'violet',
    name: 'violet',
    image: 'un spray, tout près',
    hue: '#8e64d6',
    grain: 1.1,
    slope: '+6 dB par octave',
    lesson: 'autres-couleurs',
  },
  grey: {
    id: 'grey',
    name: 'gris',
    image: 'un souffle bien égal',
    hue: '#a9a8a4',
    grain: -0.35,
    slope: "suit la courbe de l'oreille",
    lesson: 'autres-couleurs',
  },
};

/**
 * Couleur de tracé (spectres, ondes) pour une couleur de bruit. Le blanc prend la couleur du texte :
 * sa teinte crème disparaîtrait sur le fond clair.
 */
export function traceColor(color: NoiseColor): string {
  return color === 'white' ? 'ink' : COLORS[color].hue;
}

export interface VariantInfo {
  id: string;
  name: string;
  detail: string;
  lesson?: string;
}

/** Libellés des variantes, dans l'ordre d'affichage. Les identifiants sont ceux de src/dsp/catalog.ts. */
export const VARIANTS: Record<NoiseColor, VariantInfo[]> = {
  white: [
    {
      id: 'uniform',
      name: 'Tirage uniforme',
      detail: 'Chaque échantillon est tiré au hasard entre -1 et 1.',
      lesson: 'bruit-blanc',
    },
    {
      id: 'gauss',
      name: 'Tirage gaussien',
      detail: "Même couleur, autre répartition des valeurs. À l'oreille, aucune différence.",
      lesson: 'bruit-blanc',
    },
  ],
  pink: [
    { id: 'kellet', name: 'Kellet, 7 filtres', detail: 'Des filtres simples dont la somme tient la pente à 0,05 dB près.', lesson: 'bruit-rose' },
    { id: 'kellet-eco', name: 'Kellet, 3 filtres', detail: 'La version courte des mêmes filtres, à 0,5 dB près.', lesson: 'bruit-rose' },
    {
      id: 'voss',
      name: 'Voss-McCartney',
      detail: "16 rangées de hasard qui changent de moins en moins vite. Celui de l'article.",
      lesson: 'voss-mccartney',
    },
    { id: 'fft', name: 'Mise en forme par FFT', detail: 'On dessine le spectre voulu, puis on revient dans le temps.', lesson: 'bruit-rose' },
  ],
  brown: [
    { id: 'leaky', name: 'Intégrateur à fuite', detail: 'Une marche au hasard qui revient doucement vers le centre.', lesson: 'autres-couleurs' },
    {
      id: 'walk',
      name: 'Marche bornée',
      detail: "Celle de l'article. Elle colle parfois aux bornes, et ça s'entend.",
      lesson: 'autres-couleurs',
    },
    { id: 'fft', name: 'Mise en forme par FFT', detail: 'Le spectre en 1/f² dessiné directement.', lesson: 'bruit-rose' },
  ],
  blue: [
    { id: 'diff', name: 'Dérivée du rose', detail: 'La différence entre deux échantillons de rose qui se suivent.', lesson: 'autres-couleurs' },
    { id: 'fft', name: 'Mise en forme par FFT', detail: 'Le spectre qui monte de 3 dB par octave, dessiné directement.' },
  ],
  violet: [
    { id: 'diff', name: 'Dérivée du blanc', detail: 'La différence entre deux échantillons de blanc qui se suivent.', lesson: 'autres-couleurs' },
    { id: 'fft', name: 'Mise en forme par FFT', detail: 'Le spectre qui monte de 6 dB par octave.' },
  ],
  grey: [
    {
      id: 'iso226',
      name: 'Courbe ISO 226',
      detail: "Le blanc corrigé par la courbe d'égale sonie à 40 phones.",
      lesson: 'autres-couleurs',
    },
    { id: 'aweight', name: 'Pondération A inversée', detail: 'Une approximation plus ancienne de la même idée.' },
  ],
};

export interface Sound {
  id: string;
  name: string;
  hint: string;
  kind: 'color' | 'ambiance' | 'mine';
  layers: LayerSpec[];
}

function noise(id: string, color: NoiseColor, gain: number, extra: Partial<LayerSpec> = {}): LayerSpec {
  return { id, source: { kind: 'noise', color, variant: defaultVariant(color) }, gain, ...extra };
}

export function defaultVariant(color: NoiseColor): string {
  return VARIANTS[color][0].id;
}

const lp = (freq: number) => ({ on: true, freq });
const hp = (freq: number) => ({ on: true, freq });

export const COLOR_SOUNDS: Sound[] = (Object.keys(COLORS) as NoiseColor[]).map((c) => ({
  id: `couleur-${c}`,
  name: COLORS[c].name,
  hint: COLORS[c].image,
  kind: 'color',
  layers: [noise(`couleur-${c}`, c, 1)],
}));

/** Ambiances prêtes à l'emploi : des mélanges de couches, comme on en ferait dans l'atelier. */
export const AMBIANCES: Sound[] = [
  {
    id: 'bruine',
    name: 'bruine',
    hint: 'la pluie fine sur le toit',
    kind: 'ambiance',
    layers: [
      noise('bruine-rose', 'pink', 0.75, { highpass: hp(450), lowpass: lp(9000) }),
      noise('bruine-blanc', 'white', 0.22, { highpass: hp(4200), swell: 0.25 }),
      noise('bruine-brun', 'brown', 0.35, { lowpass: lp(320) }),
    ],
  },
  {
    id: 'cabine',
    name: 'cabine',
    hint: 'un long-courrier de nuit',
    kind: 'ambiance',
    layers: [
      noise('cabine-brun', 'brown', 0.95, { lowpass: lp(900), highpass: hp(28) }),
      noise('cabine-rose', 'pink', 0.38, { lowpass: lp(2200) }),
    ],
  },
  {
    id: 'ventilateur',
    name: 'ventilateur',
    hint: 'dans un coin de la chambre',
    kind: 'ambiance',
    layers: [
      noise('ventilo-rose', 'pink', 0.85, { highpass: hp(140), lowpass: lp(1700) }),
      noise('ventilo-brun', 'brown', 0.3, { lowpass: lp(240) }),
    ],
  },
  {
    id: 'ressac',
    name: 'ressac',
    hint: 'les vagues, de loin',
    kind: 'ambiance',
    layers: [
      noise('ressac-brun', 'brown', 0.9, { lowpass: lp(650), swell: 0.85 }),
      noise('ressac-rose', 'pink', 0.4, { highpass: hp(300), lowpass: lp(4200), swell: 0.7 }),
    ],
  },
  {
    id: 'vent',
    name: 'vent',
    hint: 'dans les volets',
    kind: 'ambiance',
    layers: [
      noise('vent-rose', 'pink', 0.8, { highpass: hp(260), lowpass: lp(1400), swell: 0.9, tilt: -1 }),
      noise('vent-brun', 'brown', 0.45, { swell: 0.6 }),
    ],
  },
  {
    id: 'torrent',
    name: 'torrent',
    hint: "l'eau qui dévale",
    kind: 'ambiance',
    layers: [
      noise('torrent-blanc', 'white', 0.45, { highpass: hp(400), lowpass: lp(7000) }),
      noise('torrent-rose', 'pink', 0.6),
      noise('torrent-brun', 'brown', 0.3, { lowpass: lp(500) }),
    ],
  },
  {
    id: 'orage',
    name: 'orage',
    hint: 'derrière les collines',
    kind: 'ambiance',
    layers: [
      noise('orage-brun', 'brown', 1, { lowpass: lp(260), swell: 0.9 }),
      noise('orage-rose', 'pink', 0.18, { lowpass: lp(800) }),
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
