import { Browser, expect, Locator, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../../src/app/i18n/en';
import { fr } from '../../src/app/i18n/fr';
import { encodeMix } from '../../src/app/core/share-link';
import { storeData, StoreLang, STORE_NOW } from './store-data';

// Screenshots of the app for the Google Play listing, see tests/store/README.md. These are not tests.
const OUT = process.env['STORE_OUT'] || 'play-store';
const LANGS = (process.env['STORE_LANGS'] || 'fr,en').split(',') as StoreLang[];
const DICTS = { en, fr };

/**
 * The app with the screenshot data, as if it had been used for a few weeks.
 * 1080 x 1920 (9:16, the format recommended by Google Play): a 360 x 640 dp phone at 3x.
 */
async function storeApp(browser: Browser, lang: StoreLang, theme: 'light' | 'dark') {
  const context = await browser.newContext({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: lang === 'fr' ? 'fr-FR' : 'en-US',
    timezoneId: 'Europe/Paris',
    baseURL: test.info().project.use.baseURL,
  });
  const page = await context.newPage();
  // An evening, before going to sleep: the end time of the timer follows from it. Time keeps running from
  // there (a frozen clock would stop the animations).
  await page.clock.install({ time: STORE_NOW });
  // The data is set before the app starts, only once per tab: when closing, a page that is already open would
  // write its own state over it
  await page.addInitScript(
    ([key, data]) => {
      if (sessionStorage.getItem('store-data')) return;
      localStorage.setItem(key, data);
      sessionStorage.setItem('store-data', '1');
    },
    ['bruine.v1', JSON.stringify(storeData(lang, theme))],
  );
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  return { context, page };
}

for (const lang of LANGS) {
  test(`store screenshots (${lang})`, async ({ browser }) => {
    test.setTimeout(240_000);
    const t = DICTS[lang];
    const extras = join(OUT, lang, 'extras');
    mkdirSync(extras, { recursive: true });

    for (const theme of ['light', 'dark'] as const) {
      const { context, page } = await storeApp(browser, lang, theme);
      const name = (screen: string) => `${theme}-${screen}`;
      const shot = async (screen: string) => {
        await page.evaluate(() => document.fonts.ready);
        // End of the animations (sheets, tabs) and a well-filled spectrum
        await page.waitForTimeout(1500);
        await page.screenshot({ path: join(extras, `${name(screen)}.png`), caret: 'hide' });
      };
      const tab = (key: keyof typeof t.listen.tabs) => page.getByRole('tab', { name: t.listen.tabs[key] });
      const sound = (label: string) => page.getByRole('tabpanel').getByRole('button', { name: new RegExp(`^${label},`) });
      const hold = async (target: Locator) => {
        const box = (await target.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
        await page.mouse.down();
        await page.waitForTimeout(900);
        await page.mouse.up();
      };
      const close = async (dialog: Locator) => {
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
      };
      const top = () => page.evaluate(() => window.scrollTo(0, 0));

      // Listen: the favorites, with an ambience playing
      await tab('favorites').click();
      await sound(t.ambiances.pluie.name).click();
      await expect(page.locator('b-player-bar')).toContainText(t.player.playing);
      await shot('favorites');

      // The colors, with pink playing
      await tab('colors').click();
      await sound(t.colors.pink.name).click();
      await shot('colors');

      // The ambiences
      await tab('ambiances').click();
      await sound(t.ambiances.bruine.name).click();
      await shot('ambiances');

      // My mixes
      await tab('mine').click();
      const mine = storeData(lang, theme).mixes;
      await sound(mine[0].name).click();
      await shot('mine');

      // Quick settings of a sound: volume, filters, spectrum
      await tab('ambiances').click();
      await top();
      await sound(t.ambiances.pluie.name).click();
      await hold(sound(t.ambiances.pluie.name));
      const sheet = page.getByRole('dialog', { name: t.ambiances.pluie.name });
      await expect(sheet).toBeVisible();
      await shot('sound-sheet');
      await close(sheet);

      // Night screen, timer
      await page.locator('b-player-bar').getByRole('button', { name: t.night.open.replace('{{name}}', t.ambiances.pluie.name) }).click();
      const night = page.getByRole('dialog', { name: t.night.label });
      await expect(night).toBeVisible();
      await shot('night');
      await night.getByRole('button', { name: t.player.timer, exact: true }).click();
      const timer = page.getByRole('dialog', { name: t.timer.title });
      await expect(timer).toBeVisible();
      await shot('timer');
      await timer.getByRole('button', { name: t.timer.start }).click();
      await expect(timer).toBeHidden();
      await shot('night-timer');
      await close(night);

      // Studio: a mix being composed
      await page.getByRole('link', { name: t.nav.atelier }).click();
      await expect(page.getByLabel(t.atelier.name)).toHaveValue(storeData(lang, theme).draft.name);
      await page.getByRole('button', { name: t.atelier.listenMix }).click();
      await shot('studio');
      // An open layer: its filters
      const editor = page.locator('b-layer-editor').first();
      await editor.getByRole('button', { name: new RegExp(t.layer.effects) }).click();
      // The layer right below the playback bar
      await editor.evaluate((el) => {
        const header = document.querySelector('b-player-bar')!.getBoundingClientRect().bottom;
        window.scrollBy(0, el.getBoundingClientRect().top - header - 16);
      });
      await shot('studio-effects');
      // The way a noise is made
      await top();
      await page.locator('b-layer-editor').first().getByRole('button', { name: new RegExp(`^${escape(t.layer.change.split(':')[0])}`) }).click();
      const pick = page.getByRole('dialog', { name: t.atelier.pickTitle });
      await expect(pick).toBeVisible();
      await shot('method');
      await close(pick);
      // The export
      await page.getByRole('button', { name: t.atelier.more }).click();
      await page.getByRole('button', { name: new RegExp(t.atelier.exportTitle) }).click();
      const exportSheet = page.getByRole('dialog', { name: t.atelier.exportTitle });
      await expect(exportSheet).toBeVisible();
      await shot('export');
      await close(exportSheet);

      // Settings
      await page.getByRole('link', { name: t.nav.settings }).click();
      await expect(page.getByRole('heading', { name: t.settings.title })).toBeVisible();
      await shot('settings');

      // A sound received through a link
      const shared = mine[2];
      const code = await encodeMix({ name: shared.name, layers: shared.layers });
      await page.goto(`/shared#${code}`);
      await expect(page.getByRole('heading', { level: 1, name: shared.name })).toBeVisible();
      await page.locator('b-shared').getByRole('button', { name: t.player.play }).click();
      await shot('shared');

      await context.close();
    }
  });
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
