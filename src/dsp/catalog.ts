import {
  BoundedWalk,
  Differentiator,
  Generator,
  KelletEconomy,
  KelletRefined,
  LeakyBrown,
  FIRE_PROFILE,
  Purr,
  RainDrops,
  SpectralNoise,
  VelvetNoise,
  VossMcCartney,
  WhiteGauss,
  WhiteUniform,
} from './generators';
import { Rng } from './rng';
import { shapes } from './spectra';
import { NoiseColor } from './types';

export interface VariantDef {
  id: string;
  create(rng: Rng, sampleRate: number): Generator;
  /**
   * Gain qui ramène la variante à la sonie de référence (pondération K de l'UIT-R BS.1770),
   * mesuré par tests/unit/calibrate.spec.ts. À réglage égal, toutes les couleurs sonnent
   * à peu près aussi fort.
   */
  norm: number;
}

export interface ColorDef {
  id: NoiseColor;
  defaultVariant: string;
  variants: VariantDef[];
}

/** Sonie de référence d'une couche à gain 1, par canal. */
export const REFERENCE_LOUDNESS = -22;

export const CATALOG: Record<NoiseColor, ColorDef> = {
  white: {
    id: 'white',
    defaultVariant: 'uniform',
    variants: [
      { id: 'uniform', create: (rng) => new WhiteUniform(rng), norm: 0.09578 },
      { id: 'gauss', create: (rng) => new WhiteGauss(rng), norm: 0.0553 },
    ],
  },
  pink: {
    id: 'pink',
    defaultVariant: 'kellet',
    variants: [
      { id: 'kellet', create: (rng, sr) => new KelletRefined(rng, sr), norm: 0.04909 },
      { id: 'kellet-eco', create: (rng, sr) => new KelletEconomy(rng, sr), norm: 0.04921 },
      { id: 'voss', create: (rng) => new VossMcCartney(rng), norm: 0.6562 },
      { id: 'fft', create: (rng, sr) => new SpectralNoise(rng, sr, shapes.pink), norm: 0.07459 },
    ],
  },
  brown: {
    id: 'brown',
    defaultVariant: 'leaky',
    variants: [
      { id: 'leaky', create: (rng, sr) => new LeakyBrown(rng, sr), norm: 0.4155 },
      // La marche bornée colle aux bornes : à sonie égale elle saturerait, on la laisse ~5 dB plus bas
      { id: 'walk', create: (rng) => new BoundedWalk(rng), norm: 0.6 },
      { id: 'fft', create: (rng, sr) => new SpectralNoise(rng, sr, shapes.brown), norm: 0.1637 },
    ],
  },
  blue: {
    id: 'blue',
    defaultVariant: 'diff',
    variants: [
      { id: 'diff', create: (rng, sr) => new Differentiator(new KelletRefined(rng, sr)), norm: 0.05433 },
      { id: 'fft', create: (rng, sr) => new SpectralNoise(rng, sr, shapes.blue), norm: 0.05405 },
    ],
  },
  violet: {
    id: 'violet',
    defaultVariant: 'diff',
    variants: [
      { id: 'diff', create: (rng) => new Differentiator(new WhiteUniform(rng)), norm: 0.06611 },
      { id: 'fft', create: (rng, sr) => new SpectralNoise(rng, sr, shapes.violet), norm: 0.05394 },
    ],
  },
  black: {
    id: 'black',
    defaultVariant: 'fft',
    variants: [{ id: 'fft', create: (rng, sr) => new SpectralNoise(rng, sr, shapes.black), norm: 0.1785 }],
  },
  green: {
    id: 'green',
    defaultVariant: 'fft',
    variants: [{ id: 'fft', create: (rng, sr) => new SpectralNoise(rng, sr, shapes.green), norm: 0.07919 }],
  },
  velvet: {
    id: 'velvet',
    defaultVariant: 'sparse',
    // La sonie dépend de la densité (nombre d'impulsions) : la couche la compense en temps réel
    variants: [
      { id: 'sparse', create: (rng, sr) => new VelvetNoise(rng, sr), norm: 0.2711 },
      // Chaque impulsion devient une goutte sur une vitre (stéréo : chaque goutte a sa place)
      { id: 'drops', create: (rng, sr) => new RainDrops(rng, sr), norm: 0.2401 },
      // Chaque impulsion devient un crépitement de feu : sec, contrasté, parfois en petites rafales
      { id: 'crackle', create: (rng, sr) => new RainDrops(rng, sr, FIRE_PROFILE), norm: 0.792 },
      // Des impulsions régulières, 25 par seconde, portées par une respiration : un chat qui ronronne.
      // Très contrasté (ses impulsions dépassent de 20 dB son niveau moyen) : à sonie égale il frôlerait
      // la saturation, on le laisse 5 dB plus bas
      { id: 'purr', create: (rng, sr) => new Purr(rng, sr), norm: 6.5 },
    ],
  },
  grey: {
    id: 'grey',
    defaultVariant: 'iso226',
    variants: [
      { id: 'iso226', create: (rng, sr) => new SpectralNoise(rng, sr, shapes.greyIso226), norm: 0.05647 },
      { id: 'aweight', create: (rng, sr) => new SpectralNoise(rng, sr, shapes.greyAWeighting), norm: 0.06266 },
    ],
  },
};

export function findVariant(color: NoiseColor, variant: string): VariantDef {
  const def = CATALOG[color] ?? CATALOG.pink;
  return def.variants.find((v) => v.id === variant) ?? def.variants.find((v) => v.id === def.defaultVariant)!;
}
