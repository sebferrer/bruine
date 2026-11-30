import { expect, Page, test } from '@playwright/test';
import { en } from '../../src/app/i18n/en';
import { fr } from '../../src/app/i18n/fr';

// Le site web (npm run build:web), servi comme sur un hébergement statique : une copie de la page
// par adresse. Le navigateur des tests est en français (playwright.config.ts) : le site doit quand
// même s'ouvrir en anglais, la langue par défaut.

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

async function outputPeak(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const analyser = (window as unknown as { bruineAudio?: { analyser: AnalyserNode | null } }).bruineAudio?.analyser;
    if (!analyser) return 0;
    const data = new Float32Array(analyser.fftSize);
    let peak = 0;
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r, 60));
      analyser.getFloatTimeDomainData(data);
      for (const v of data) peak = Math.max(peak, Math.abs(v));
    }
    return peak;
  });
}

const cards = (page: Page) => page.locator('.cards');

test('the home page is in English, with the app button near the top', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page).toHaveTitle(en.home.title);
  await expect(page.getByRole('heading', { level: 1, name: en.home.heroTitle })).toBeVisible();
  // « Obtenir l'appli » se voit sans faire défiler, dans la barre du haut et sous le titre
  const getApp = page.getByRole('button', { name: en.home.getApp });
  await expect(getApp).toHaveCount(3);
  await expect(getApp.first()).toBeInViewport();
  await expect(getApp.nth(1)).toBeInViewport();
  // Pas de menu de l'appli ni de barre de lecture sur l'accueil
  await expect(page.locator('b-player-bar')).toHaveCount(0);
  // Les six couleurs principales, chacune avec son texte
  await expect(cards(page).locator('li')).toHaveCount(6);
  for (const color of ['white', 'pink', 'brown', 'grey', 'blue', 'violet'] as const) {
    await expect(cards(page).getByRole('heading', { name: en.home.colors[color].title })).toBeVisible();
    await expect(cards(page).getByText(en.home.colors[color].use)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('"Get the app" says the app is coming soon', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: en.home.getApp }).nth(1).click();
  await expect(page.getByRole('status').filter({ hasText: 'Google Play' })).toHaveText(en.home.soon);
});

test('a color plays from the home page, and pauses on a second press', async ({ page }) => {
  await page.goto('/');
  const white = cards(page).getByRole('button', { name: `${en.home.colors.white.title}, ${en.colors.white.image}` });
  await white.click();
  await expect(white).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.01);
  await white.click();
  await expect(white).toHaveAttribute('aria-pressed', 'false');
});

test('the whole app runs in the browser, and the logo leads back home', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.getByRole('link', { name: en.home.tryIt }).first().click();
  await expect(page).toHaveURL(/\/listen$/);
  await expect(page.getByRole('tab', { name: en.listen.tabs.colors })).toBeVisible();
  await page.getByRole('button', { name: /^pink,/ }).click();
  await expect(page.locator('b-player-bar')).toContainText('pink');
  await page.getByRole('link', { name: en.nav.atelier }).click();
  await expect(page).toHaveURL(/\/studio$/);
  await page.getByRole('link', { name: en.nav.home }).click();
  await expect(page.getByRole('heading', { level: 1, name: en.home.heroTitle })).toBeVisible();
  expect(errors).toEqual([]);
});

test('every address opens directly, as on a plain static host', async ({ page }) => {
  await page.goto('/studio');
  await expect(page.getByRole('heading', { name: en.atelier.title })).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: en.settings.title })).toBeVisible();
  // Dans le navigateur, les réglages renvoient vers l'appli pour la lecture écran éteint
  await expect(page.getByRole('button', { name: en.home.getApp })).toBeVisible();
  await page.goto('/listen');
  await expect(page.getByRole('tab', { name: en.listen.tabs.colors })).toBeVisible();
});

test('another language can be chosen from the footer, and is kept', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Français' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.getByRole('heading', { level: 1, name: fr.home.heroTitle })).toBeVisible();
  await expect(page).toHaveTitle(fr.home.title);
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: fr.home.heroTitle })).toBeVisible();
  // Et dans l'appli aussi
  await page.getByRole('link', { name: fr.home.tryIt }).first().click();
  await expect(page.getByRole('tab', { name: fr.listen.tabs.colors })).toBeVisible();
});

test('nothing overflows sideways on a small phone, in any language', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/');
  for (const name of ['English', 'Français', 'Deutsch', 'Español', 'Italiano', 'Português', '日本語']) {
    await page.getByRole('button', { name, exact: true }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, name).toBeLessThanOrEqual(0);
  }
});
