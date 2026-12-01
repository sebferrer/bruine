import { FILTER_MODES, FilterMode, FilterSpec, LayerSpec, NOISE_COLORS, NoiseColor } from '../../dsp/types';
import { defaultVariant, VARIANTS } from './sounds';
import type { SavedMix } from './store.service';

/**
 * Tout ce qui vient de l'extérieur (un fichier de sauvegarde, un lien partagé) passe par ici : on ne garde
 * que des couches de bruit valides, avec des valeurs bornées. Un fichier abîmé ou trafiqué ne peut ni
 * planter le moteur, ni faire un son dangereux (le plafond de sécurité s'applique de toute façon).
 */

/** Au-delà, un mélange devient lourd à calculer sur un petit téléphone. */
export const MAX_LAYERS = 12;
export const MAX_NAME = 40;

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, min: number, max: number): number | undefined =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : undefined;

function filter(x: unknown): FilterSpec | undefined {
  if (!isObject(x) || typeof x['on'] !== 'boolean') return undefined;
  const freq = num(x['freq'], 20, 20000);
  if (freq === undefined) return undefined;
  const mode = FILTER_MODES.includes(x['mode'] as FilterMode) ? (x['mode'] as FilterMode) : undefined;
  return { on: x['on'], freq, ...(mode ? { mode } : {}) };
}

function layer(x: unknown, index: number): LayerSpec | null {
  if (!isObject(x) || !isObject(x['source'])) return null;
  const source = x['source'];
  if (source['kind'] !== 'noise' || !NOISE_COLORS.includes(source['color'] as NoiseColor)) return null;
  const color = source['color'] as NoiseColor;
  const variant = VARIANTS[color].includes(source['variant'] as string) ? (source['variant'] as string) : defaultVariant(color);
  const density = num(source['velvetDensity'], 20, 20000);
  const vossMask = num(source['vossMask'], 0, 0xffff);
  const walkStep = num(source['walkStep'], 0.001, 0.2);
  const gain = num(x['gain'], 0, 1);
  if (gain === undefined) return null;
  const out: LayerSpec = {
    id: `c${index + 1}`,
    source: {
      kind: 'noise',
      color,
      variant,
      ...(density !== undefined ? { velvetDensity: Math.round(density) } : {}),
      ...(vossMask !== undefined ? { vossMask: Math.round(vossMask) } : {}),
      ...(walkStep !== undefined ? { walkStep } : {}),
    },
    gain,
  };
  const lowpass = filter(x['lowpass']);
  const highpass = filter(x['highpass']);
  if (lowpass) out.lowpass = lowpass;
  if (highpass) out.highpass = highpass;
  const tilt = num(x['tilt'], -6, 6);
  const width = num(x['width'], 0, 1);
  const swell = num(x['swell'], 0, 1);
  if (tilt !== undefined) out.tilt = tilt;
  if (width !== undefined) out.width = width;
  if (swell !== undefined) out.swell = swell;
  if (typeof x['swellGroup'] === 'string' && x['swellGroup'].length <= 40) out.swellGroup = x['swellGroup'];
  if (x['muted'] === true) out.muted = true;
  return out;
}

/** Des couches de bruit sûres, ou null s'il n'y a rien d'utilisable. */
export function sanitizeLayers(x: unknown): LayerSpec[] | null {
  if (!Array.isArray(x)) return null;
  const layers = x
    .slice(0, MAX_LAYERS)
    .map((l, i) => layer(l, i))
    .filter((l): l is LayerSpec => l !== null)
    .map((l, i) => ({ ...l, id: `c${i + 1}` }));
  return layers.length ? layers : null;
}

export function sanitizeName(x: unknown): string {
  return typeof x === 'string' ? x.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_NAME) : '';
}

// --- Sauvegardes

export interface Backup {
  app: 'bruine';
  kind: 'backup';
  version: 1;
  exportedAt: string;
  mixes: SavedMix[];
  favorites: string[];
}

export function makeBackup(mixes: SavedMix[], favorites: string[]): Backup {
  return { app: 'bruine', kind: 'backup', version: 1, exportedAt: new Date().toISOString(), mixes, favorites };
}

/** Le contenu d'une sauvegarde, nettoyé ; null si ce n'est pas une sauvegarde de Bruine. */
export function parseBackup(text: string): { mixes: SavedMix[]; favorites: string[] } | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(data) || data['app'] !== 'bruine' || data['kind'] !== 'backup' || !Array.isArray(data['mixes'])) return null;
  const now = Date.now();
  const mixes: SavedMix[] = [];
  for (const m of data['mixes']) {
    if (!isObject(m) || typeof m['id'] !== 'string' || !/^[\w-]{1,40}$/.test(m['id'])) continue;
    const layers = sanitizeLayers(m['layers']);
    if (!layers) continue;
    mixes.push({
      id: m['id'],
      name: sanitizeName(m['name']) || m['id'],
      layers,
      createdAt: num(m['createdAt'], 0, now) ?? now,
      updatedAt: num(m['updatedAt'], 0, now) ?? now,
    });
  }
  const favorites = Array.isArray(data['favorites'])
    ? data['favorites'].filter((f): f is string => typeof f === 'string' && /^[\w-]{1,60}$/.test(f))
    : [];
  return { mixes, favorites };
}
