import { FilterMode, LayerSpec, NOISE_COLORS, NoiseColor } from '../../dsp/types';

/**
 * The catalog of sounds. The texts (names, images, explanations) are in the translations (src/app/i18n): only
 * what does not depend on the language is here.
 */
export interface ColorInfo {
  id: NoiseColor;
  /** Color of the circle. */
  hue: string;
  /**
   * Exponent of the 2D texture (amplitude ∝ f^exponent): the grain of the circle follows the color of the
   * noise.
   */
  grain: number;
}

export const COLORS: Record<NoiseColor, ColorInfo> = {
  white: { id: 'white', hue: '#f1eee8', grain: 0 },
  pink: { id: 'pink', hue: '#f2a2b3', grain: -0.95 },
  // Terracotta rather than plain brown: a warm, light brown that suggests clay (and "red noise")
  brown: { id: 'brown', hue: '#c7704d', grain: -1.7 },
  black: { id: 'black', hue: '#2f3138', grain: -2.3 },
  green: { id: 'green', hue: '#86b07e', grain: -0.7 },
  grey: { id: 'grey', hue: '#a9a8a4', grain: -0.35 },
  blue: { id: 'blue', hue: '#4f86e3', grain: 0.55 },
  violet: { id: 'violet', hue: '#8e64d6', grain: 1.1 },
  velvet: { id: 'velvet', hue: '#8f3d5e', grain: 0.25 },
};

/**
 * Line color (spectra) for a noise color. White takes the text color: its cream tint would disappear on the
 * light background. Black, on the other hand, would disappear on the dark background.
 */
export function traceColor(color: NoiseColor): string {
  return color === 'white' || color === 'black' ? 'ink' : COLORS[color].hue;
}

/** Variants of each color, in display order (ids from src/dsp/catalog.ts). */
export const VARIANTS: Record<NoiseColor, string[]> = {
  white: ['uniform', 'gauss'],
  pink: ['kellet', 'kellet-eco', 'voss', 'fft'],
  brown: ['leaky', 'walk', 'fft'],
  black: ['fft'],
  green: ['fft'],
  grey: ['iso226', 'aweight'],
  blue: ['diff', 'fft'],
  violet: ['diff', 'fft'],
  velvet: ['sparse', 'drops', 'crackle', 'purr'],
};

export function defaultVariant(color: NoiseColor): string {
  return VARIANTS[color][0];
}

export interface Sound {
  id: string;
  kind: 'color' | 'ambiance' | 'mine';
  layers: LayerSpec[];
  /** For a color: which one. */
  color?: NoiseColor;
  /** For the user's own mix: the name given to it. */
  name?: string;
}

function noise(id: string, color: NoiseColor, gain: number, extra: Partial<LayerSpec> = {}): LayerSpec {
  const { source, ...rest } = extra;
  return { id, source: source ?? { kind: 'noise', color, variant: defaultVariant(color) }, gain, ...rest };
}

/** A layer of raindrops (variant of velvet), `density` drops per second. */
function drops(id: string, density: number, gain: number, extra: Partial<LayerSpec> = {}): LayerSpec {
  return noise(id, 'velvet', gain, { source: { kind: 'noise', color: 'velvet', variant: 'drops', velvetDensity: density }, ...extra });
}

/** A layer of fire crackles (variant of velvet), `density` crackles per second. */
function crackles(id: string, density: number, gain: number, extra: Partial<LayerSpec> = {}): LayerSpec {
  return noise(id, 'velvet', gain, { source: { kind: 'noise', color: 'velvet', variant: 'crackle', velvetDensity: density }, ...extra });
}

const lp = (freq: number, mode?: FilterMode) => ({ on: true, freq, mode });
const hp = (freq: number, mode?: FilterMode) => ({ on: true, freq, mode });

export const COLOR_SOUNDS: Sound[] = NOISE_COLORS.map((c) => ({
  id: `couleur-${c}`,
  kind: 'color',
  color: c,
  layers: [noise(`couleur-${c}`, c, 1)],
}));

/** Cutoffs of "duvet", found by comparing the engine's spectrum with that of the video. */
const DUVET_HP = 215;
const DUVET_LP = 5200;
const DUVET_TILT = -0.5;

/**
 * Ready-made ambiences: mixes of layers, like the ones made in the Studio.
 * All set around the same loudness (about -27 LUFS, measured): going from one to another does not make the
 * volume jump. A test checks this.
 */
export const AMBIANCES: Sound[] = [
  {
    // Reproduces the "white noise" of a 10-hour video: in fact a brown noise with the extreme lows cut and
    // the highs softened, at 12 dB per octave on both sides. Measured spectrum: 0.8 dB off on average.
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
      noise('bruine-rose', 'pink', 0.54, { highpass: hp(450), lowpass: lp(9000) }),
      // The patter of fine drops on the roof (before: a frozen white noise, without grain)
      drops('bruine-gouttes', 6000, 0.22, { highpass: hp(1800, 'svf12'), swell: 0.25 }),
      noise('bruine-brun', 'brown', 0.25, { lowpass: lp(320) }),
    ],
  },
  {
    // Tuned on two recordings of rain on a window: same spectrum (within a few dB per octave), about as many
    // drops standing out from the curtain of rain (11 per second against 12 to 14), slightly softer than in
    // reality (at most 11 dB above the curtain, against 15)
    id: 'pluie',
    kind: 'ambiance',
    layers: [
      // The curtain of rain: a soft hush that barely varies
      noise('pluie-rideau', 'pink', 0.54, { highpass: hp(100, 'svf12'), lowpass: lp(3000, 'svf12'), swell: 0.15 }),
      // Hundreds of small drops on the window, too many to tell apart
      drops('pluie-gouttes', 1500, 0.63, { lowpass: lp(5000, 'svf12') }),
      // And from time to time, a bigger drop
      drops('pluie-grosses', 25, 0.63),
    ],
  },
  {
    // Rain on the canvas of a tent, tuned on a recording: the sound sits between 500 Hz and 2 kHz, with
    // almost no highs, and many more drops stand out one by one than on a window (25 per second, against 7
    // for "rain" and nearly 50 in the recording)
    id: 'bivouac',
    kind: 'ambiance',
    layers: [
      // The drops that snap on the canvas, right overhead
      drops('bivouac-toile', 250, 1, { tilt: -3 }),
      // The dense patter of all the others
      drops('bivouac-averse', 1500, 1, { lowpass: lp(2500, 'svf12'), tilt: -3 }),
      // The rain outside, muffled by the canvas
      noise('bivouac-dehors', 'pink', 0.5, { highpass: hp(280, 'svf12'), lowpass: lp(900, 'svf12'), swell: 0.2 }),
    ],
  },
  {
    // A fireplace: the dull rumble of the flames, their breath, dry crackles, and sizzling embers
    id: 'cheminee',
    kind: 'ambiance',
    layers: [
      noise('cheminee-flammes', 'brown', 0.8, { highpass: hp(40, 'svf12'), lowpass: lp(350, 'svf12'), swell: 0.35 }),
      noise('cheminee-souffle', 'pink', 0.18, { highpass: hp(600, 'svf12'), lowpass: lp(4000, 'svf12'), swell: 0.3 }),
      crackles('cheminee-crepitements', 5, 0.35),
      crackles('cheminee-braises', 60, 0.3, { highpass: hp(1500, 'svf12') }),
    ],
  },
  {
    // A campfire: the same fire, outdoors, with a little wind fanning the flames (same swell)
    id: 'feu',
    kind: 'ambiance',
    layers: [
      noise('feu-flammes', 'brown', 0.85, { highpass: hp(40, 'svf12'), lowpass: lp(450, 'svf12'), swell: 0.5, swellGroup: 'feu' }),
      noise('feu-souffle', 'pink', 0.2, { highpass: hp(400, 'svf12'), lowpass: lp(3000, 'svf12'), swell: 0.3 }),
      crackles('feu-crepitements', 7, 0.35),
      crackles('feu-braises', 80, 0.3, { highpass: hp(1500, 'svf12') }),
      noise('feu-vent', 'pink', 0.55, { highpass: hp(150, 'svf12'), lowpass: lp(900, 'svf12'), swell: 0.85, swellGroup: 'feu' }),
    ],
  },
  {
    // A cat purring very close, in the quiet of a bedroom. The purr is narrowed towards the center: the cat
    // is in one precise place, not all around the head
    id: 'ronron',
    kind: 'ambiance',
    layers: [
      noise('ronron-chat', 'velvet', 0.9, { source: { kind: 'noise', color: 'velvet', variant: 'purr' }, width: 0.4 }),
      noise('ronron-chambre', 'brown', 0.3, { highpass: hp(60, 'svf12'), lowpass: lp(400, 'svf12') }),
    ],
  },
  {
    id: 'cabine',
    kind: 'ambiance',
    layers: [
      noise('cabine-brun', 'brown', 0.61, { lowpass: lp(900), highpass: hp(28) }),
      noise('cabine-rose', 'pink', 0.24, { lowpass: lp(2200) }),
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
      noise('vent-rose', 'pink', 1, { highpass: hp(260), lowpass: lp(1400), swell: 0.9, tilt: -1 }),
      noise('vent-brun', 'brown', 0.6, { swell: 0.6 }),
    ],
  },
  {
    // The calm water of a lake: a mass of water that undulates, a lapping, and a drop from time to time
    id: 'lac',
    kind: 'ambiance',
    layers: [
      noise('lac-eau', 'brown', 1, { highpass: hp(80, 'svf12'), lowpass: lp(500, 'svf12'), swell: 0.7 }),
      noise('lac-clapotis', 'pink', 0.8, { highpass: hp(300, 'svf12'), lowpass: lp(1800, 'svf12'), swell: 0.85 }),
      drops('lac-gouttes', 6, 0.6, { lowpass: lp(2000, 'svf12') }),
    ],
  },
  {
    // Wind over the dunes: a deep breath, in gusts; the lows, the air and the fine sand rise and fall
    // together (same swell)
    id: 'desert',
    kind: 'ambiance',
    layers: [
      noise('desert-souffle', 'brown', 1, { highpass: hp(35, 'svf12'), lowpass: lp(420, 'svf12'), swell: 0.9, swellGroup: 'desert' }),
      noise('desert-air', 'pink', 0.5, { highpass: hp(220, 'svf12'), lowpass: lp(1300, 'svf12'), swell: 0.95, swellGroup: 'desert', tilt: -1 }),
      noise('desert-sable', 'white', 0.06, { highpass: hp(3500, 'svf12'), lowpass: lp(9000, 'svf12'), swell: 0.95, swellGroup: 'desert' }),
    ],
  },
  {
    // Wind in tall grass: a gentle breeze and the rustling of the stems
    id: 'prairie',
    kind: 'ambiance',
    layers: [
      noise('prairie-brise', 'pink', 1, { highpass: hp(180, 'svf12'), lowpass: lp(1200, 'svf12'), swell: 0.5 }),
      noise('prairie-herbes', 'white', 1, { highpass: hp(1800, 'svf12'), lowpass: lp(8000, 'svf12'), swell: 0.6 }),
    ],
  },
  {
    id: 'torrent',
    kind: 'ambiance',
    layers: [
      noise('torrent-blanc', 'white', 0.19, { highpass: hp(400), lowpass: lp(7000) }),
      // Bubbles and splashes: a grain that white noise alone does not have
      drops('torrent-bulles', 5000, 0.22, { highpass: hp(500, 'svf12') }),
      noise('torrent-rose', 'pink', 0.37),
      noise('torrent-brun', 'brown', 0.19, { lowpass: lp(500) }),
    ],
  },
  {
    id: 'orage',
    kind: 'ambiance',
    layers: [
      noise('orage-noir', 'black', 0.62, { swell: 0.9 }),
      noise('orage-brun', 'brown', 0.39, { lowpass: lp(260), swell: 0.7 }),
      noise('orage-rose', 'pink', 0.12, { lowpass: lp(800) }),
    ],
  },
];

export interface DiscPart {
  color: NoiseColor;
  weight: number;
  /** Correction of the texture grain according to the layer's filters (negative: blurrier). */
  grain: number;
  /** Swell of the layer, drawn as slow bands. */
  swell: number;
}

/**
 * What it takes to draw the circle of a sound: its colors, their weight, and a grain that accounts for the
 * filters (a low-pass coarsens the grain, a high-pass refines it), so that two ambiences with the same colors
 * do not look alike.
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
