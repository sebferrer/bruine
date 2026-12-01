/*
 * Images de la fiche Google Play, prêtes à envoyer : les captures de l'appli (play-store/<langue>/extras, prises
 * par npm run screenshots:store) dans un téléphone, avec leur légende, sur le fond de la fiche. Plus la bannière
 * (feature graphic, 1024 x 500) et le logo sous toutes ses formes (play-store/logo).
 * Même construction que les images de Life Notes (play-store/listing-generator), aux couleurs de Bruine.
 *
 * Usage : npm run listing:store [-- fr] [-- en]
 * Textes, captures et couleurs : scripts/store/config/<langue>.json. Voir tests/store/README.md.
 */
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT = process.env.STORE_OUT || join(ROOT, 'play-store');
const CSS = readFileSync(join(HERE, 'template.css'), 'utf-8');
// Largeur et hauteur de chaque type d'image (Google Play : le grand côté au plus deux fois le petit)
const SIZES = { standard: [1080, 1920], feature: [1024, 500] };

const font = (file) =>
  `data:font/woff2;base64,${readFileSync(join(ROOT, 'node_modules/@fontsource-variable', file)).toString('base64')}`;
// Les polices de l'appli : Fraunces pour les titres, Atkinson Hyperlegible pour le reste
const FONTS = `
@font-face { font-family: 'Fraunces Variable'; font-weight: 100 900; src: url(${font('fraunces/files/fraunces-latin-soft-normal.woff2')}) format('woff2-variations');
  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
@font-face { font-family: 'Fraunces Variable'; font-weight: 100 900; src: url(${font('fraunces/files/fraunces-latin-ext-soft-normal.woff2')}) format('woff2-variations');
  unicode-range: U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@font-face { font-family: 'Atkinson Hyperlegible Next Variable'; font-weight: 200 800; src: url(${font('atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2')}) format('woff2-variations'); }
`;

/** Le fond de la fiche : le bleu nuit de l'icône, qui tourne au prune vers le bas. */
const BACKGROUND = {
  standard: 'linear-gradient(180deg, #111723 0%, #1b1d33 45%, #3a2342 100%)',
  feature: 'linear-gradient(150deg, #111723 0%, #1d1e36 50%, #42264a 100%)',
};

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const dataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;

// Une capture de play-store/<langue>/extras
function screenshot(lang, name) {
  const file = join(OUT, lang, 'extras', `${name}.png`);
  if (!existsSync(file)) throw new Error(`${file} manque : lancer d'abord « npm run screenshots:store »`);
  return dataUrl(file);
}

const STATUS_ICONS =
  '<span class="status-icons">' +
  '<svg viewBox="0 0 24 24"><path d="M12 21.5 23.6 7.3A18.6 18.6 0 0 0 .4 7.3z"/></svg>' +
  '<svg viewBox="0 0 24 24"><path d="M2 22h20V2z"/></svg>' +
  '<svg viewBox="0 0 12 24"><path d="M3.5 1.5h5v2H11v19.5H1V3.5h2.5z"/></svg>' +
  '</span>';

function phoneHtml(image, time) {
  return `<div class="phone">
    <div class="phone-button phone-power"></div>
    <div class="phone-button phone-volume"></div>
    <div class="phone-frame">
      <div class="phone-screen">
        <div class="status-bar"><span>${escapeHtml(time)}</span><div class="phone-camera"></div>${STATUS_ICONS}</div>
        <img class="screen-image" src="${image}">
        <div class="phone-home-indicator"></div>
      </div>
    </div>
  </div>`;
}

function page(body) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>${FONTS}${CSS}</style></head>
<body>${body}<script>(${prepare.toString()})();</script></body></html>`;
}

function slideHtml(slide, config, lang, logo) {
  const [width, height] = SIZES[slide.type];
  const phone = `<div class="phone-wrapper">${phoneHtml(screenshot(lang, slide.screen), config.statusBarTime)}</div>`;
  let content;
  let sides = '';
  if (slide.type === 'feature') {
    const tagline = slide.tagline ? `<span class="tagline">${escapeHtml(slide.tagline)}</span>` : '';
    content = `<div class="feature-title-row"><img class="feature-logo" src="${logo}">
      <div class="template-text"><h1 class="template-title">${escapeHtml(slide.title)}${tagline}</h1></div></div>${phone}`;
    sides = `<div class="side side-left"><p class="side-text">${escapeHtml(slide.left)}</p></div>
      <div class="side side-right"><p class="side-text">${escapeHtml(slide.right)}</p>
        <div class="dots"><span style="background:#f2a2b3"></span><span style="background:#f1eee8"></span><span style="background:#c7704d"></span></div>
      </div>`;
  } else {
    content = `<div class="template-text fit"><h1 class="template-title">${escapeHtml(slide.title)}</h1></div>${phone}`;
  }
  return page(`<div class="template template-${slide.type}"
    style="width: ${width}px; height: ${height}px; background: ${slide.background || BACKGROUND[slide.type]};">
    <canvas class="grain" width="${width}" height="${height}"></canvas>
    <div class="template-safe-zone">${content}</div>${sides}
  </div>`);
}

/** Le logo et le nom côte à côte, pour un fond clair (light) ou sombre (dark). */
function wordmarkHtml(symbol, ink) {
  return page(`<div class="wordmark" style="display: inline-flex; align-items: center; gap: 56px; padding: 40px 72px 40px 40px;">
    <img src="${symbol}" style="width: 300px; height: 300px;">
    <span style="font-family: 'Fraunces Variable', Georgia, serif; font-variation-settings: 'SOFT' 100; font-weight: 600;
      font-size: 250px; line-height: 1; letter-spacing: -0.01em; color: ${ink}; padding-bottom: 30px;">Bruine</span>
  </div>`);
}

// Dans la page, avant la capture
async function prepare() {
  await document.fonts.ready;
  await Promise.all(Array.from(document.images).map((image) => image.decode().catch(() => undefined)));
  const luminance = (d, i) => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;

  // La barre d'état prend la couleur du haut de la capture ; la barre de gestes reste lisible sur son bas
  for (const screen of document.querySelectorAll('.phone-screen')) {
    const image = screen.querySelector('.screen-image');
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const top = (4 * canvas.width + 4) * 4;
    const bottom = ((canvas.height - 4) * canvas.width + canvas.width / 2) * 4;
    screen.style.setProperty('--status-bg', `rgb(${data[top]}, ${data[top + 1]}, ${data[top + 2]})`);
    screen.style.setProperty('--status-fg', luminance(data, top) > 0.5 ? '#1b1b1b' : '#f2f2f2');
    screen.style.setProperty('--indicator', luminance(data, bottom) > 0.5 ? 'rgba(0, 0, 0, .35)' : 'rgba(255, 255, 255, .5)');
  }

  // Le grain, toujours le même (xorshift à graine fixe)
  for (const canvas of document.querySelectorAll('canvas.grain')) {
    const context = canvas.getContext('2d');
    const image = context.createImageData(canvas.width, canvas.height);
    let x = 0x9e3779b9;
    for (let i = 0; i < image.data.length; i += 4) {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      const v = 128 + (((x >>> 0) % 97) - 48);
      image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
      image.data[i + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }

  // Les légendes rapetissent jusqu'à tenir dans leur zone
  for (const title of document.querySelectorAll('.fit .template-title')) {
    const box = title.parentElement;
    let size = parseFloat(getComputedStyle(title).fontSize);
    while ((title.offsetHeight > box.clientHeight || title.scrollWidth > title.clientWidth + 1) && size > 40) {
      size -= 2;
      title.style.fontSize = `${size}px`;
    }
  }
  // Le titre de la bannière aussi, sur une ligne
  for (const title of document.querySelectorAll('.template-feature .template-title')) {
    const row = title.closest('.feature-title-row');
    let size = parseFloat(getComputedStyle(title).fontSize);
    while (row.scrollWidth > row.clientWidth + 1 && size > 30) {
      size -= 2;
      title.style.fontSize = `${size}px`;
    }
  }
  document.body.dataset.ready = 'true';
}

async function logos(browser) {
  const { outputFiles } = await build({
    entryPoints: [join(ROOT, 'scripts/icons/icon-entry.ts')],
    bundle: true,
    format: 'iife',
    write: false,
  });
  const tab = await browser.newPage();
  await tab.setContent('<!doctype html><meta charset="utf-8">');
  await tab.addScriptTag({ content: outputFiles[0].text });
  const files = await tab.evaluate(() => window.makeLogos());
  await tab.close();
  const dir = join(OUT, 'logo');
  mkdirSync(dir, { recursive: true });
  for (const [name, url] of Object.entries(files)) {
    writeFileSync(join(dir, name), Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${relative(ROOT, join(dir, name))}`);
  }
  // Le logo et le nom, en PNG transparent
  const symbol = dataUrl(join(dir, 'bruine-symbol-1024.png'));
  for (const [name, ink] of [
    ['bruine-wordmark-light.png', '#221c18'],
    ['bruine-wordmark-dark.png', '#fbf7f2'],
  ]) {
    const tab = await browser.newPage({ viewport: { width: 1400, height: 500 } });
    await tab.setContent(wordmarkHtml(symbol, ink));
    await tab.waitForSelector('body[data-ready]', { state: 'attached' });
    await tab.locator('.wordmark').screenshot({ path: join(dir, name), omitBackground: true });
    await tab.close();
    console.log(`${relative(ROOT, join(dir, name))}`);
  }
  return dataUrl(join(dir, 'bruine-logo-1024.png'));
}

async function main() {
  const langs = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ['fr', 'en'];
  // Chrome installé, comme les tests (PW_CHANNEL=chromium : celui de « npx playwright install chromium »)
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' });
  try {
    const logo = await logos(browser);
    for (const lang of langs) {
      const config = JSON.parse(readFileSync(join(HERE, 'config', `${lang}.json`), 'utf-8'));
      const out = join(OUT, lang, 'listing');
      rmSync(out, { recursive: true, force: true });
      mkdirSync(out, { recursive: true });
      for (const slide of config.slides) {
        if (!(slide.type in SIZES)) throw new Error(`${lang}/${slide.id} : type inconnu « ${slide.type} »`);
        const [width, height] = SIZES[slide.type];
        const tab = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
        await tab.setContent(slideHtml(slide, config, lang, logo));
        await tab.waitForSelector('body[data-ready]', { state: 'attached', timeout: 30000 });
        // La bannière sans couche alpha, comme le demande Google Play : un JPEG
        const feature = slide.type === 'feature';
        const file = join(out, `${slide.id}.${feature ? 'jpg' : 'png'}`);
        await tab.locator('.template').screenshot(feature ? { path: file, type: 'jpeg', quality: 95 } : { path: file });
        await tab.close();
        console.log(`${relative(ROOT, file)}  ${width} x ${height}`);
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
