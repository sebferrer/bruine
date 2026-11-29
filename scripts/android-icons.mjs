// Génère les icônes PNG des Android antérieurs à 8.0 (les plus récents utilisent l'icône adaptative en
// vecteur, res/drawable/ic_launcher_foreground_bruine.xml) à partir de resources/icon.svg.
// Usage : node scripts/android-icons.mjs (Playwright et Chrome installés)
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

const svg = readFileSync('resources/icon.svg', 'utf-8');
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
const page = await browser.newPage();
for (const [density, size] of Object.entries(sizes)) {
  for (const round of [false, true]) {
    await page.setViewportSize({ width: size, height: size });
    const radius = round ? '50%' : '18%';
    await page.setContent(
      `<html><body style="margin:0;background:transparent">
        <div style="width:${size}px;height:${size}px;border-radius:${radius};overflow:hidden">
          ${svg.replace('width="1024" height="1024"', `width="${size}" height="${size}"`)}
        </div></body></html>`,
    );
    const name = round ? 'ic_launcher_round.png' : 'ic_launcher.png';
    await page.screenshot({
      path: `android/app/src/main/res/mipmap-${density}/${name}`,
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    });
  }
}
await browser.close();
console.log('Icônes générées');
