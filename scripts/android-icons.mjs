// Generates the Android icons from the real grain of the app's circles (scripts/icons/icon-entry.ts):
// adaptive icon (foreground), legacy square and round icons, Play Store icon.
// Usage: node scripts/android-icons.mjs (Playwright and Chrome installed). The result is the same every time.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const { outputFiles } = await build({ entryPoints: ['scripts/icons/icon-entry.ts'], bundle: true, format: 'iife', write: false });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' });
const page = await browser.newPage();
await page.setContent('<!doctype html><meta charset="utf-8">');
await page.addScriptTag({ content: outputFiles[0].text });
const icons = await page.evaluate(() => window.makeIcons());
for (const [name, url] of Object.entries(icons)) {
  const file = name === 'playstore.png' ? 'android/app/src/main/ic_launcher-playstore.png' : join('android/app/src/main/res', name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(file);
}
await browser.close();
