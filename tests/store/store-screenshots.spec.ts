import { Browser, expect, Locator, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../../src/app/i18n/en';
import { fr } from '../../src/app/i18n/fr';
import { encodeMix } from '../../src/app/core/share-link';
import { storeData, StoreLang, STORE_NOW } from './store-data';

// Captures de l'appli pour la fiche Google Play, voir tests/store/README.md. Ce ne sont pas des tests.
const OUT = process.env['STORE_OUT'] || 'play-store';
const LANGS = (process.env['STORE_LANGS'] || 'fr,en').split(',') as StoreLang[];
const DICTS = { en, fr };

/**
 * L'appli avec les données des captures, comme si on l'utilisait depuis quelques semaines.
 * 1080 x 1920 (9:16, le format conseillé par Google Play) : un téléphone de 360 x 640 dp en 3x.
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
  // Un soir, avant de dormir : l'heure de fin de la minuterie en découle. Le temps continue de passer
  // à partir de là (une horloge figée arrêterait les animations).
  await page.clock.install({ time: STORE_NOW });
  // Les données sont posées avant le démarrage de l'appli, une seule fois par onglet : en se fermant, une
  // page déjà ouverte réécrirait son propre état par-dessus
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
        // Fin des animations (feuilles, onglets) et spectre bien rempli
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

      // Écouter : les favoris, une ambiance qui joue
      await tab('favorites').click();
      await sound(t.ambiances.pluie.name).click();
      await expect(page.locator('b-player-bar')).toContainText(t.player.playing);
      await shot('favorites');

      // Les couleurs, le rose qui joue
      await tab('colors').click();
      await sound(t.colors.pink.name).click();
      await shot('colors');

      // Les ambiances
      await tab('ambiances').click();
      await sound(t.ambiances.bruine.name).click();
      await shot('ambiances');

      // Mes mélanges
      await tab('mine').click();
      const mine = storeData(lang, theme).mixes;
      await sound(mine[0].name).click();
      await shot('mine');

      // Réglages rapides d'un son : volume, filtres, spectre
      await tab('ambiances').click();
      await top();
      await sound(t.ambiances.pluie.name).click();
      await hold(sound(t.ambiances.pluie.name));
      const sheet = page.getByRole('dialog', { name: t.ambiances.pluie.name });
      await expect(sheet).toBeVisible();
      await shot('sound-sheet');
      await close(sheet);

      // Écran de nuit, minuterie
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

      // Atelier : un mélange en cours de composition
      await page.getByRole('link', { name: t.nav.atelier }).click();
      await expect(page.getByLabel(t.atelier.name)).toHaveValue(storeData(lang, theme).draft.name);
      await page.getByRole('button', { name: t.atelier.listenMix }).click();
      await shot('studio');
      // Une couche ouverte : ses filtres
      const editor = page.locator('b-layer-editor').first();
      await editor.getByRole('button', { name: new RegExp(t.layer.effects) }).click();
      // La couche juste sous la barre de lecture
      await editor.evaluate((el) => {
        const header = document.querySelector('b-player-bar')!.getBoundingClientRect().bottom;
        window.scrollBy(0, el.getBoundingClientRect().top - header - 16);
      });
      await shot('studio-effects');
      // La façon de fabriquer un bruit
      await top();
      await page.locator('b-layer-editor').first().getByRole('button', { name: new RegExp(`^${escape(t.layer.change.split(':')[0])}`) }).click();
      const pick = page.getByRole('dialog', { name: t.atelier.pickTitle });
      await expect(pick).toBeVisible();
      await shot('method');
      await close(pick);
      // L'export
      await page.getByRole('button', { name: t.atelier.more }).click();
      await page.getByRole('button', { name: new RegExp(t.atelier.exportTitle) }).click();
      const exportSheet = page.getByRole('dialog', { name: t.atelier.exportTitle });
      await expect(exportSheet).toBeVisible();
      await shot('export');
      await close(exportSheet);

      // Réglages
      await page.getByRole('link', { name: t.nav.settings }).click();
      await expect(page.getByRole('heading', { name: t.settings.title })).toBeVisible();
      await shot('settings');

      // Un son reçu par un lien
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
