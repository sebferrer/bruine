import type { LayerSpec } from '../../src/dsp/types';

// Data for the Google Play listing screenshots: a few saved mixes and favorites, as after a few weeks of use.
// Always the same, so that the screenshots are identical from one run to the next.

export type StoreLang = 'fr' | 'en';

/** A Sunday evening, 10:40 PM: time to go to bed. */
export const STORE_NOW = new Date('2026-11-29T22:40:00+01:00');

const day = 24 * 3600 * 1000;

const lp = (freq: number) => ({ on: true, freq });
const hp = (freq: number) => ({ on: true, freq });

function noise(id: string, color: string, variant: string, gain: number, extra: Partial<LayerSpec> = {}): LayerSpec {
  return { id, source: { kind: 'noise', color, variant } as LayerSpec['source'], gain, ...extra };
}

const NAMES = {
  fr: ['Sommeil profond', 'Bivouac', 'Train de nuit', 'Concentration', 'Sieste de Léo'],
  en: ['Deep sleep', 'Bivouac', 'Night train', 'Focus', "Leo's nap"],
};

function mixes(lang: StoreLang) {
  const [deep, tent, train, focus, nap] = NAMES[lang];
  const now = STORE_NOW.getTime();
  const mix = (id: string, name: string, age: number, layers: LayerSpec[]) => ({
    id,
    name,
    layers,
    createdAt: now - age * day,
    updatedAt: now - age * day,
  });
  return [
    mix('m1', deep, 24, [
      noise('c1', 'brown', 'leaky', 0.9, { lowpass: lp(700) }),
      noise('c2', 'pink', 'kellet', 0.35, { lowpass: lp(2500), swell: 0.3 }),
    ]),
    mix('m2', tent, 17, [
      noise('c1', 'pink', 'kellet', 0.5, { highpass: hp(400), lowpass: lp(7000), swell: 0.2 }),
      { ...noise('c2', 'velvet', 'drops', 0.45), source: { kind: 'noise', color: 'velvet', variant: 'drops', velvetDensity: 900 } },
      noise('c3', 'brown', 'leaky', 0.35, { lowpass: lp(300) }),
    ]),
    mix('m3', train, 9, [
      noise('c1', 'brown', 'leaky', 1, { lowpass: lp(400), swell: 0.45 }),
      noise('c2', 'pink', 'voss', 0.3, { highpass: hp(200), lowpass: lp(1500) }),
      { ...noise('c3', 'velvet', 'sparse', 0.2), source: { kind: 'noise', color: 'velvet', variant: 'sparse', velvetDensity: 40 } },
    ]),
    mix('m4', focus, 5, [
      noise('c1', 'grey', 'iso226', 0.7),
      noise('c2', 'pink', 'voss', 0.35, { tilt: -1 }),
    ]),
    mix('m5', nap, 2, [noise('c1', 'pink', 'kellet', 0.8, { lowpass: lp(3000) }), noise('c2', 'brown', 'leaky', 0.4)]),
  ];
}

/** What the app keeps in its local storage (key bruine.v1). */
export function storeData(lang: StoreLang, theme: 'light' | 'dark') {
  const all = mixes(lang);
  const tent = all[1];
  return {
    version: 1,
    mixes: all,
    // The rain, slightly softened
    tweaks: { pluie: { volume: 0.85, lowpass: { on: true, freq: 3200 }, highpass: { on: false, freq: 120 } } },
    // The Studio reopens the mix in progress
    draft: { mixId: tent.id, name: tent.name, layers: tent.layers },
    lastSoundId: 'pluie',
    lastTimer: 45,
    theme,
    lang,
    favorites: ['pluie', 'mix-m1', 'couleur-pink', 'duvet', 'couleur-brown', 'mix-m3'],
    tabs: ['favorites', 'colors', 'ambiances', 'mine'],
    volume: 1,
    showVolume: false,
  };
}
