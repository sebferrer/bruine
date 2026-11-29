/**
 * Description d'une scène sonore : sérialisable en JSON (réglages enregistrés, messages vers
 * l'AudioWorklet, export).
 */

export type NoiseColor = 'white' | 'pink' | 'brown' | 'black' | 'green' | 'grey' | 'blue' | 'violet' | 'velvet';

/** Ordre d'affichage : du plus chaud (grave) au plus froid (aigu), le velours à part. */
export const NOISE_COLORS: readonly NoiseColor[] = [
  'white',
  'pink',
  'brown',
  'black',
  'green',
  'grey',
  'blue',
  'violet',
  'velvet',
];

export interface NoiseSource {
  kind: 'noise';
  color: NoiseColor;
  variant: string;
  /** Voss-McCartney : masque des rangées actives (bit j = rangée j). Toutes par défaut. */
  vossMask?: number;
  /** Marche bornée : taille du pas (0,02 dans l'article). */
  walkStep?: number;
  /** Velours : nombre d'impulsions (ou de gouttes) par seconde (peu : des gouttes, beaucoup : un souffle très doux). */
  velvetDensity?: number;
}

export interface ToneSource {
  kind: 'tone';
  freq: number;
}

export interface MessageSource {
  kind: 'message';
  /** Identifiant du contenu : un nouveau message déclenche un fondu enchaîné. */
  key: string;
  pixels: number[];
  rows: number;
  cols: number;
  columnMs: number;
  fLow: number;
  fHigh: number;
}

export type SourceSpec = NoiseSource | ToneSource | MessageSource;

/**
 * Pente d'un filtre. 'svf' : 24 dB/octave (net, par défaut). 'svf12' : 12 dB/octave (moyen).
 * 'onepole' : 6 dB/octave, le filtre à un pôle de l'article (progressif).
 */
export type FilterMode = 'svf' | 'svf12' | 'onepole';

export const FILTER_MODES: readonly FilterMode[] = ['svf', 'svf12', 'onepole'];

export interface FilterSpec {
  on: boolean;
  /** Fréquence de coupure en Hz. */
  freq: number;
  mode?: FilterMode;
}

/** Ancien nom, gardé pour les réglages déjà enregistrés. */
export type LowpassSpec = FilterSpec;

export interface FilterChain {
  lowpass?: FilterSpec;
  highpass?: FilterSpec;
  /** Pente ajoutée, en dB/octave, autour de 1 kHz. */
  tilt?: number;
}

export interface LayerSpec extends FilterChain {
  id: string;
  source: SourceSpec;
  /** Gain linéaire, 1 = niveau de référence. */
  gain: number;
  muted?: boolean;
  /** 0 = même bruit dans les deux oreilles, 1 = un bruit indépendant par canal (défaut). */
  width?: number;
  /** Houle : le volume monte et descend lentement, au hasard (0 à 1). */
  swell?: number;
  /**
   * Couches d'un même groupe : leur houle suit la même courbe (les rafales d'un même vent font monter
   * ensemble le grave et le souffle). Sans groupe, chaque couche a sa propre houle.
   */
  swellGroup?: string;
  /** Échantillonneur-bloqueur en Hz (0 = désactivé). */
  hold?: number;
  /** Inverse la polarité (déphasage de 180°). */
  invert?: boolean;
  /** Retard en millisecondes (0 à 5), pour la démo de l'anti-bruit. */
  delay?: number;
  /** Graine fixe. Deux couches de même graine et même variante produisent le même bruit. */
  seed?: number;
}

export interface MasterSpec extends FilterChain {
  gain: number;
}

export interface Scene {
  layers: LayerSpec[];
  master: MasterSpec;
}

export type EngineCommand =
  | { type: 'scene'; scene: Scene }
  | { type: 'play'; fadeMs?: number }
  | { type: 'pause'; fadeMs?: number }
  | { type: 'sleep'; seconds: number | null; fadeSeconds?: number };

export type EngineEvent =
  | { type: 'paused' }
  | { type: 'ended' }
  | { type: 'error'; message: string };

export function emptyScene(): Scene {
  return { layers: [], master: { gain: 1 } };
}
