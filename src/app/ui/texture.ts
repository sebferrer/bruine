import { Fft } from '../../dsp/fft';
import { hashString, Rng } from '../../dsp/rng';
import { NoiseColor } from '../../dsp/types';
import { COLORS } from '../core/sounds';

/**
 * Textures des cercles : du bruit en deux dimensions, de la même couleur que le son.
 * Le blanc donne de la neige, le rose des nuages, le brun de grosses taches, le violet un grain très fin.
 * Synthèse par FFT, donc la texture se répète sans raccord visible (elle peut défiler à l'infini).
 */
export const TEXTURE_SIZE = 256;

export interface TexturePart {
  color: NoiseColor;
  weight: number;
  /** Correction de l'exposant selon les filtres (négatif : grain plus gros, plus flou). */
  grain?: number;
  /** Houle de la couche (0 à 1) : dessinée en larges bandes lentes. */
  swell?: number;
}

const fields = new Map<string, Float32Array>();
const urls = new Map<string, string>();

/** Champ 2D normalisé dont l'amplitude spectrale suit |k|^exposant. */
function field(exponent: number, seed: number): Float32Array {
  const e = Math.round(exponent * 10) / 10;
  const key = `${e}:${seed}`;
  const cached = fields.get(key);
  if (cached) return cached;
  const n = TEXTURE_SIZE;
  const rng = new Rng(seed);
  const re = new Float64Array(n * n);
  const im = new Float64Array(n * n);
  for (let y = 0; y < n; y++) {
    const ky = y <= n / 2 ? y : y - n;
    for (let x = 0; x < n; x++) {
      const kx = x <= n / 2 ? x : x - n;
      const r = Math.sqrt(kx * kx + ky * ky);
      // Au-delà d'un rayon, on coupe : le grain le plus fin ne doit pas faire un damier
      const a = r === 0 ? 0 : Math.pow(r, e) * (r > n * 0.42 ? 0 : 1);
      re[y * n + x] = a * rng.gauss();
      im[y * n + x] = a * rng.gauss();
    }
  }
  const fft = new Fft(n);
  const rowRe = new Float64Array(n);
  const rowIm = new Float64Array(n);
  for (let y = 0; y < n; y++) {
    rowRe.set(re.subarray(y * n, y * n + n));
    rowIm.set(im.subarray(y * n, y * n + n));
    fft.transform(rowRe, rowIm, true);
    re.set(rowRe, y * n);
    im.set(rowIm, y * n);
  }
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      rowRe[y] = re[y * n + x];
      rowIm[y] = im[y * n + x];
    }
    fft.transform(rowRe, rowIm, true);
    for (let y = 0; y < n; y++) re[y * n + x] = rowRe[y];
  }
  let mean = 0;
  for (let i = 0; i < n * n; i++) mean += re[i];
  mean /= n * n;
  let v = 0;
  for (let i = 0; i < n * n; i++) v += (re[i] - mean) ** 2;
  const sd = Math.sqrt(v / (n * n)) || 1;
  const out = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) out[i] = (re[i] - mean) / sd;
  fields.set(key, out);
  return out;
}

function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * URL d'une texture. Une couleur seule garde son grain. Un mélange devient une seule matière : la teinte
 * moyenne de ses couches, le grain de sa pente réelle (filtres compris), et des bandes lentes s'il ondule.
 */
export function textureUrl(parts: TexturePart[]): string {
  const list = parts.length ? parts : [{ color: 'grey' as NoiseColor, weight: 1 }];
  const key = list.map((p) => `${p.color}:${p.weight.toFixed(2)}:${p.grain ?? 0}:${(p.swell ?? 0).toFixed(1)}`).join('|');
  const cached = urls.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const total = list.reduce((s, p) => s + p.weight, 0) || 1;
  const rgb = [0, 0, 0];
  let exponent = 0;
  let swell = 0;
  for (const p of list) {
    const c = hexToRgb(COLORS[p.color].hue);
    const w = p.weight / total;
    rgb[0] += c[0] * w;
    rgb[1] += c[1] * w;
    rgb[2] += c[2] * w;
    exponent += (COLORS[p.color].grain + (p.grain ?? 0)) * w;
    swell = Math.max(swell, (p.swell ?? 0) * Math.min(1, p.weight / total + 0.3));
  }
  const seed = list.length === 1 ? 0xb2 + list[0].color.charCodeAt(0) * 7919 : hashString(key);
  const f = field(exponent, seed);

  const n = TEXTURE_SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const x = i % n;
    const y = (i - x) / n;
    // Un grain discret : on doit sentir la matière du bruit sans salir la couleur
    let shade = 1 + 0.11 * Math.tanh(f[i] * 0.8);
    if (swell > 0) {
      // Deux vagues par motif, légèrement ondulées : le motif reste raccordable dans les deux sens
      const wave = Math.sin(2 * Math.PI * ((2 * y) / n + 0.08 * Math.sin((2 * Math.PI * x) / n)));
      shade *= 1 + 0.24 * swell * wave;
    }
    img.data[i * 4] = Math.min(255, rgb[0] * shade);
    img.data[i * 4 + 1] = Math.min(255, rgb[1] * shade);
    img.data[i * 4 + 2] = Math.min(255, rgb[2] * shade);
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // JPEG plutôt que PNG : du grain se compresse mal sans perte (≈ 150 Ko par texture en PNG), et l'encodage est plus rapide
  const url = canvas.toDataURL('image/jpeg', 0.9);
  urls.set(key, url);
  return url;
}

/**
 * Prépare des textures à l'avance, une par temps mort du navigateur. Sans ça, ouvrir un onglet plein de
 * cercles (les ambiances) calcule une vingtaine de textures d'un coup et fige l'écran un instant.
 */
export function warmTextures(list: TexturePart[][]): void {
  if (typeof document === 'undefined') return;
  const queue = [...list];
  const idle: (cb: () => void) => void =
    'requestIdleCallback' in window ? (cb) => requestIdleCallback(cb, { timeout: 2000 }) : (cb) => setTimeout(cb, 50);
  const next = () => {
    const parts = queue.shift();
    if (!parts) return;
    textureUrl(parts);
    idle(next);
  };
  idle(next);
}
