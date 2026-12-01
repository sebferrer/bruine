/**
 * Icône de Bruine : trois cercles l'un dans l'autre (rose, blanc, brun), comme le disque de l'ambiance
 * « bruine », avec le vrai grain de bruit des cercles de l'appli, sur fond bleu nuit.
 */
import { textureUrl } from '../../src/app/ui/texture';

const NIGHT = '#111723';

async function load(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

async function patterns(ctx: CanvasRenderingContext2D) {
  const out: Record<string, CanvasPattern> = {};
  for (const color of ['pink', 'white', 'brown'] as const) {
    out[color] = ctx.createPattern(await load(textureUrl([{ color, weight: 1 }])), 'repeat')!;
  }
  return out;
}

/** Les trois cercles, centrés en (c, c), rayon extérieur r. */
async function discs(ctx: CanvasRenderingContext2D, c: number, r: number): Promise<void> {
  const p = await patterns(ctx);
  // Le grain à l'échelle de l'appli : un motif à peu près aussi large que le cercle
  const scale = (2 * r) / 256;
  const rings: [string, number][] = [
    ['pink', r],
    ['white', r * 0.69],
    ['brown', r * 0.42],
  ];
  for (const [color, radius] of rings) {
    // Les cercles intérieurs descendent : des bulles posées l'une dans l'autre, pas une cible
    const cy = c + (r - radius) * 0.55;
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, cy, radius, 0, 2 * Math.PI);
    ctx.closePath();
    const pattern = p[color];
    pattern.setTransform(new DOMMatrix().translate(c, cy).scale(scale));
    ctx.fillStyle = pattern;
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.018);
    ctx.strokeStyle = 'rgba(20, 16, 14, 0.22)';
    ctx.stroke();
    ctx.restore();
  }
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  return [cv, cv.getContext('2d')!];
}

/** Premier plan d'icône adaptative : 108 dp, cercles dans la zone sûre (66 dp). */
async function foreground(size: number): Promise<string> {
  const [cv, ctx] = canvas(size);
  await discs(ctx, size / 2, (31 / 108) * size);
  return cv.toDataURL('image/png');
}

/**
 * Icône complète (anciens Android, Play Store, logos) : fond nuit, carré arrondi avec marge (square),
 * rond, plein (full : Google Play arrondit lui-même) ou carré arrondi sans marge (tile).
 */
async function full(size: number, shape: 'square' | 'round' | 'full' | 'tile'): Promise<string> {
  const [cv, ctx] = canvas(size);
  ctx.fillStyle = NIGHT;
  if (shape === 'round') {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - size * 0.02, 0, 2 * Math.PI);
    ctx.fill();
  } else if (shape === 'square') {
    const m = size * 0.04;
    ctx.beginPath();
    ctx.roundRect(m, m, size - 2 * m, size - 2 * m, size * 0.2);
    ctx.fill();
  } else if (shape === 'tile') {
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, size * 0.225);
    ctx.fill();
  } else {
    ctx.fillRect(0, 0, size, size);
  }
  await discs(ctx, size / 2, size * (shape === 'full' || shape === 'tile' ? 0.31 : 0.33));
  return cv.toDataURL('image/png');
}

(window as unknown as { makeIcons: () => Promise<Record<string, string>> }).makeIcons = async () => {
  const out: Record<string, string> = {};
  const densities: [string, number][] = [
    ['mdpi', 1],
    ['hdpi', 1.5],
    ['xhdpi', 2],
    ['xxhdpi', 3],
    ['xxxhdpi', 4],
  ];
  for (const [d, k] of densities) {
    out[`mipmap-${d}/ic_launcher_foreground.png`] = await foreground(Math.round(108 * k));
    out[`mipmap-${d}/ic_launcher.png`] = await full(Math.round(48 * k), 'square');
    out[`mipmap-${d}/ic_launcher_round.png`] = await full(Math.round(48 * k), 'round');
  }
  out['playstore.png'] = await full(512, 'full');
  return out;
};

/** Le logo, pour la fiche Google Play, le site et le reste (npm run listing:store). */
(window as unknown as { makeLogos: () => Promise<Record<string, string>> }).makeLogos = async () => {
  const [cv, ctx] = canvas(1024);
  // Les seuls cercles, sur fond transparent
  await discs(ctx, 512, 1024 * 0.48);
  return {
    // L'icône de la fiche : 512 x 512, carrée et pleine, Google Play arrondit ses coins
    'bruine-icon-512.png': await full(512, 'full'),
    'bruine-logo-1024.png': await full(1024, 'tile'),
    'bruine-logo-round-1024.png': await full(1024, 'round'),
    'bruine-symbol-1024.png': cv.toDataURL('image/png'),
  };
};
