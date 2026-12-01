import { FILTER_MODES, FilterMode, FilterSpec, LayerSpec, NOISE_COLORS } from '../../dsp/types';
import { sanitizeLayers, sanitizeName } from './mix-format';
import { VARIANTS } from './sounds';

/**
 * Un mélange dans un lien : https://bruine.app/shared#<code>. Le code est dans l'ancre (après #) : le
 * navigateur ne l'envoie jamais au serveur, le mélange reste entre les deux personnes.
 *
 * Le code : un premier caractère pour le format, puis du base64 sans caractère spécial pour une adresse.
 * - « 1 » : le mélange en tableaux compacts, compressé (deflate). Une ambiance de 3 couches tient en
 *   une centaine de caractères.
 * - « 0 » : les mêmes tableaux sans compression, si le navigateur ne sait pas compresser.
 *
 * Une couche : [couleur, variante, gain, passe-bas, passe-haut, pente, largeur, houle, densité, coupée,
 * groupe de houle], les nombres arrondis, les valeurs par défaut en fin de tableau omises. Un filtre :
 * 0 s'il est coupé, sinon [fréquence, pente]. Au décodage, tout repasse par sanitizeLayers.
 */
export const SHARE_BASE = 'https://bruine.app/shared';

export interface SharedMix {
  name: string;
  layers: LayerSpec[];
}

type Packed = [string, unknown[][]];

const r2 = (x: number) => Math.round(x * 100) / 100;

function packFilter(f: FilterSpec | undefined): unknown {
  if (!f?.on) return 0;
  return [Math.round(f.freq), FILTER_MODES.indexOf(f.mode ?? 'svf')];
}

function unpackFilter(x: unknown): FilterSpec | undefined {
  if (!Array.isArray(x)) return undefined;
  return { on: true, freq: x[0] as number, mode: FILTER_MODES[x[1] as number] ?? ('svf' as FilterMode) };
}

function packLayer(l: LayerSpec): unknown[] {
  if (l.source.kind !== 'noise') return [];
  const s = l.source;
  const a: unknown[] = [
    NOISE_COLORS.indexOf(s.color),
    Math.max(0, VARIANTS[s.color].indexOf(s.variant)),
    r2(l.gain),
    packFilter(l.lowpass),
    packFilter(l.highpass),
    r2(l.tilt ?? 0),
    r2(l.width ?? 1),
    r2(l.swell ?? 0),
    s.velvetDensity ?? 0,
    l.muted ? 1 : 0,
    l.swellGroup ?? '',
  ];
  const defaults: unknown[] = [null, null, null, 0, 0, 0, 1, 0, 0, 0, ''];
  while (a.length > 3 && a[a.length - 1] === defaults[a.length - 1]) a.pop();
  return a;
}

function unpackLayer(a: unknown[]): unknown {
  const color = NOISE_COLORS[a[0] as number];
  if (!color) return null;
  return {
    source: { kind: 'noise', color, variant: VARIANTS[color][a[1] as number], velvetDensity: a[8] || undefined },
    gain: a[2],
    lowpass: unpackFilter(a[3]),
    highpass: unpackFilter(a[4]),
    tilt: a[5] ?? 0,
    width: a[6] ?? 1,
    swell: a[7] ?? 0,
    muted: a[9] === 1,
    swellGroup: a[10] || undefined,
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const s = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

/** Le code d'un mélange, à mettre après # dans le lien. */
export async function encodeMix(mix: SharedMix): Promise<string> {
  const packed: Packed = [sanitizeName(mix.name), mix.layers.map(packLayer)];
  const json = new TextEncoder().encode(JSON.stringify(packed));
  if (!canCompress()) return '0' + toBase64Url(json);
  return '1' + toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function shareUrl(mix: SharedMix): Promise<string> {
  return `${SHARE_BASE}#${await encodeMix(mix)}`;
}

/** Le mélange d'un code (ou d'un lien entier) ; null si le code est abîmé ou ne contient rien d'utilisable. */
export async function decodeMix(input: string): Promise<SharedMix | null> {
  const code = input.includes('#') ? input.slice(input.indexOf('#') + 1) : input;
  if (code.length < 2 || code.length > 8000) return null;
  try {
    let bytes = fromBase64Url(code.slice(1));
    if (code[0] === '1') {
      if (!canCompress()) return null;
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    } else if (code[0] !== '0') {
      return null;
    }
    if (bytes.length > 100_000) return null;
    const data = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[1])) return null;
    const layers = sanitizeLayers((data[1] as unknown[]).map((l) => (Array.isArray(l) ? unpackLayer(l) : null)));
    if (!layers) return null;
    return { name: sanitizeName(data[0]), layers };
  } catch {
    return null;
  }
}
