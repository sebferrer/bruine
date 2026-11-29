import { expect, Page, test } from '@playwright/test';
import { de } from '../../src/app/i18n/de';
import { en } from '../../src/app/i18n/en';
import { es } from '../../src/app/i18n/es';
import { fr } from '../../src/app/i18n/fr';
import { it } from '../../src/app/i18n/it';
import { ja } from '../../src/app/i18n/ja';
import { pt } from '../../src/app/i18n/pt';

/** Niveau crête de ce qui sort du moteur, lu sur l'AnalyserNode (crochet exposé sous automatisation). */
async function outputPeak(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const audio = (window as unknown as { bruineAudio?: { analyser: AnalyserNode | null } }).bruineAudio;
    const analyser = audio?.analyser;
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

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

const player = (page: Page) => page.locator('b-player-bar');

/** Régler le son en cours : la barre de lecture ouvre l'écran de nuit, qui ouvre les réglages. */
async function adjustFromPlayer(page: Page, name: string): Promise<void> {
  await player(page).getByRole('button', { name: `Show ${name} full screen` }).click();
  await page.getByRole('dialog', { name: 'Night screen' }).getByRole('button', { name: `Adjust ${name}` }).click();
}
const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name });

test.describe('listen', () => {
  test('the app is in English by default, with nothing fixed at the bottom of the screen', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(tab(page, 'Colors')).toBeVisible();
    // Le menu et la barre de lecture sont en haut ; aucun élément fixé en bas de l'écran
    const fixedAtBottom = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('body *')].some((el) => {
        const s = getComputedStyle(el);
        return (s.position === 'fixed' || s.position === 'sticky') && s.bottom === '0px' && el.offsetHeight > 0;
      }),
    );
    expect(fixedAtBottom).toBe(false);
  });

  test('tapping a circle plays it, tapping again pauses it', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/');
    await page.getByRole('button', { name: /^pink,/ }).click();
    await expect(player(page)).toContainText('pink');
    await expect(player(page)).toContainText('Playing');
    await expect.poll(() => outputPeak(page), { timeout: 5000 }).toBeGreaterThan(0.005);

    await page.getByRole('button', { name: /^pink,/ }).click();
    await expect(player(page)).toContainText('Paused');
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { bruineAudio: { context: AudioContext } }).bruineAudio.context.state))
      .toBe('suspended');
    expect(errors).toEqual([]);
  });

  test('new colors from Wikipedia are there and play', async ({ page }) => {
    await page.goto('/');
    for (const name of ['green', 'black', 'velvet']) {
      await page.getByRole('button', { name: new RegExp(`^${name},`) }).click();
      await expect(player(page)).toContainText(name);
      await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.002);
    }
  });

  test('duvet and rain are among the ambiences, and play', async ({ page }) => {
    await page.goto('/');
    await tab(page, 'Ambiences').click();
    for (const name of ['duvet', 'rain']) {
      await page.getByRole('tabpanel').getByRole('button', { name: new RegExp(`^${name},`) }).click();
      await expect(player(page)).toContainText(name);
      await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.002);
    }
  });

  test('the player opens a night screen: big circle, play, pause, timer', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^pink,/ }).click();
    await player(page).getByRole('button', { name: 'Show pink full screen' }).click();
    const night = page.getByRole('dialog', { name: 'Night screen' });
    await expect(night.getByRole('heading', { name: 'pink' })).toBeVisible();
    await expect(night).toContainText('Playing');
    await night.getByRole('button', { name: 'Pause' }).click();
    await expect(night).toContainText('Paused');
    await night.getByRole('button', { name: 'Play' }).click();
    await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.002);
    // La minuterie s'ouvre par-dessus, et Échap referme d'abord la minuterie, puis l'écran de nuit
    await night.getByRole('button', { name: 'Timer' }).click();
    await expect(page.getByRole('dialog', { name: 'Sleep timer' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(night).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(night).toBeHidden();
    await expect(player(page)).toContainText('pink');
  });

  test('switching sounds does not cut the sound', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^brown,/ }).click();
    await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.005);
    await tab(page, 'Ambiences').click();
    await page.getByRole('button', { name: /^cabin,/ }).click();
    await expect(player(page)).toContainText('cabin');
    expect(await outputPeak(page)).toBeGreaterThan(0.002);
  });

  test('the volume slider is hidden by default; once shown in the settings, it applies to everything', async ({ page }) => {
    await page.goto('/');
    await expect(player(page).getByLabel('Volume')).toHaveCount(0);
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('switch', { name: 'Show a volume slider' }).click();
    await expect(page.getByRole('switch', { name: 'Show a volume slider' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('link', { name: 'Listen', exact: true }).click();
    await page.getByRole('button', { name: /^pink,/ }).click();
    await page.waitForTimeout(800);
    const loud = await outputPeak(page);
    await player(page).getByLabel('Volume').fill('100');
    await expect.poll(() => outputPeak(page)).toBeLessThan(loud / 3);
  });

  test('sound settings survive a reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^white,/ }).click();
    await adjustFromPlayer(page, 'white');
    const sheet = page.getByRole('dialog', { name: 'white' });
    await sheet.getByLabel('Soften the highs').fill('300');
    await expect(sheet.locator('output').nth(1)).toContainText('above');
    await page.waitForTimeout(500);
    await page.reload();
    await adjustFromPlayer(page, 'white');
    await expect(page.getByRole('dialog', { name: 'white' }).locator('output').nth(1)).toContainText('above');
  });

  test('favorites: add one, then the app opens on the Favorites tab', async ({ page }) => {
    await page.goto('/');
    await tab(page, 'Ambiences').click();
    await page.getByRole('button', { name: /^drizzle,/ }).click();
    await adjustFromPlayer(page, 'drizzle');
    await page.getByRole('button', { name: 'Add to favorites' }).click();
    await expect(page.getByRole('button', { name: 'In your favorites' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.reload();
    await expect(tab(page, /Favorites/)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel').getByRole('button', { name: /^drizzle,/ })).toBeVisible();
  });

  test('sleep timer, set to the minute', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^pink,/ }).click();
    await page.getByRole('button', { name: /^Timer/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Sleep timer' });
    await sheet.getByRole('button', { name: 'More minutes' }).click();
    await sheet.getByRole('button', { name: 'More minutes' }).click();
    await sheet.getByRole('button', { name: 'More minutes' }).click();
    await sheet.getByRole('button', { name: 'Start the timer' }).click();
    await expect(player(page)).toContainText('33 min');
  });
});

test.describe('studio', () => {
  test('compose, save: back to My mixes, and the studio is ready for a new mix', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'Add brown' }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(2);
    await expect(page.locator('b-layer-editor').nth(0)).toContainText('pink');
    await expect(page.locator('b-layer-editor').nth(1)).toContainText('brown');

    await page.getByRole('button', { name: /Change color or method: pink/ }).click();
    await page.getByRole('dialog', { name: 'Color and method' }).getByRole('radio', { name: /Voss-McCartney/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('b-layer-editor').first()).toContainText('Voss-McCartney');

    await page.getByLabel('Mix name').fill('my night');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(tab(page, 'My mixes')).toHaveAttribute('aria-selected', 'true');
    const mine = page.getByRole('tabpanel');
    await expect(mine.getByRole('button', { name: /^my night,/ })).toBeVisible();

    await page.getByRole('link', { name: 'Studio' }).click();
    await expect(page.getByRole('heading', { name: 'Compose a mix' })).toBeVisible();

    await page.getByRole('link', { name: 'Listen', exact: true }).click();
    await page.getByRole('tabpanel').getByRole('button', { name: /^my night,/ }).click();
    await adjustFromPlayer(page, 'my night');
    await page.getByRole('button', { name: 'Delete this mix' }).click();
    await page.getByRole('button', { name: 'Yes' }).click();
    await expect(page.getByRole('tabpanel').getByRole('button', { name: /^my night,/ })).toHaveCount(0);
  });

  test('in the studio, what you adjust is what you hear', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^brown,/ }).click();
    await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.005);
    await page.getByRole('link', { name: 'Studio' }).click();
    await page.getByRole('button', { name: 'Add pink' }).click();
    await expect(player(page)).toContainText('Studio, playing');
    await page.waitForTimeout(800);
    const loud = await outputPeak(page);
    await page.locator('b-layer-editor').first().getByLabel('Volume').fill('20');
    await expect.poll(() => outputPeak(page)).toBeLessThan(loud / 4);
  });

  test('touching the spectrum plays the mix, touching it again pauses it', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'Pause this mix' }).click();
    await expect(player(page)).toContainText('Studio, paused');
    await page.getByRole('button', { name: 'Play this mix' }).click();
    await expect(player(page)).toContainText('Studio, playing');
    await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.005);
  });

  test('velvet layers have a density setting', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Add velvet' }).click();
    await expect(page.locator('b-layer-editor').first().getByLabel('Density')).toBeVisible();
  });

  test('both filters offer three slopes: sharp, medium, gentle', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Add pink' }).click();
    const editor = page.locator('b-layer-editor').first();
    await editor.getByRole('button', { name: /Filters and effects/ }).click();
    await editor.getByLabel('Soften the highs').fill('500');
    const slope = editor.getByRole('radiogroup', { name: 'Slope of the high cut' });
    await expect(slope.getByRole('radio')).toHaveText(['Sharp', 'Medium', 'Gentle']);
    await slope.getByRole('radio', { name: 'Medium' }).click();
    await expect(slope.getByRole('radio', { name: 'Medium' })).toHaveAttribute('aria-checked', 'true');
    await editor.getByLabel('Lighten the lows').fill('300');
    const low = editor.getByRole('radiogroup', { name: 'Slope of the low cut' });
    await low.getByRole('radio', { name: 'Gentle' }).click();
    await expect(low.getByRole('radio', { name: 'Gentle' })).toHaveAttribute('aria-checked', 'true');
    // Changer la coupure garde la pente choisie
    await editor.getByLabel('Lighten the lows').fill('400');
    await expect(low.getByRole('radio', { name: 'Gentle' })).toHaveAttribute('aria-checked', 'true');
  });

  test('velvet can turn into raindrops', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Add velvet' }).click();
    await page.getByRole('button', { name: /Change color or method: velvet/ }).click();
    await page.getByRole('dialog', { name: 'Color and method' }).getByRole('radio', { name: /Raindrops/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('b-layer-editor').first()).toContainText('Raindrops');
    await expect(page.locator('b-layer-editor').first().getByLabel('Density')).toBeVisible();
  });

  test('remove a layer, then undo', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'Add grey' }).click();
    await page.getByRole('button', { name: 'Remove layer 2' }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(2);
  });

  test('export one minute as WAV', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('button', { name: /Export as WAV/ }).click();
    await page.getByRole('radio', { name: /^1 min/ }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^bruine-.*\.wav$/);
    const path = await file.path();
    const { statSync, readFileSync } = await import('node:fs');
    expect(statSync(path).size).toBe(44 + 60 * 48000 * 4);
    expect(readFileSync(path).subarray(0, 4).toString()).toBe('RIFF');
  });
});

test.describe('settings', () => {
  test('dark theme', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.waitForTimeout(500);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('the language menu lists the seven languages, all ready', async ({ page }) => {
    await page.goto('/reglages');
    await page.getByRole('button', { name: 'Language, English' }).click();
    const sheet = page.getByRole('dialog', { name: 'Language' });
    await expect(sheet.getByRole('radio')).toHaveCount(7);
    await expect(sheet.getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true');
    for (const radio of await sheet.getByRole('radio').all()) await expect(radio).toBeEnabled();
    await expect(sheet.locator('img.flag')).toHaveCount(7);
    // Les drapeaux se chargent vraiment
    const loaded = await sheet.locator('img.flag').evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0));
    expect(loaded).toBe(true);
  });

  test('every language can be chosen, and the Listen tabs fit on a small phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    const all = [
      ['English', 'en', en],
      ['Français', 'fr', fr],
      ['Deutsch', 'de', de],
      ['Español', 'es', es],
      ['Italiano', 'it', it],
      ['Português', 'pt', pt],
      ['日本語', 'ja', ja],
    ] as const;
    let current = 'English';
    for (const [name, id, dict] of all) {
      await page.goto('/reglages');
      await page.getByRole('button', { name: new RegExp(`, ${current}$`) }).click();
      await page.getByRole('dialog').getByRole('radio', { name }).click();
      current = name;
      await expect(page.locator('html')).toHaveAttribute('lang', id);
      await expect(page.getByRole('heading', { name: dict.settings.title })).toBeVisible();
      await page.waitForTimeout(400);
      await page.goto('/');
      await expect(tab(page, dict.listen.tabs.colors)).toBeVisible();
      const fits = await page.locator('[role=tablist]').evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
      expect(fits, `les onglets tiennent en ${id}`).toBe(true);
    }
  });

  test('French, everywhere, and kept after a reload', async ({ page }) => {
    await page.goto('/reglages');
    await page.getByRole('button', { name: 'Language, English' }).click();
    await page.getByRole('radio', { name: 'Français' }).click();
    await expect(page.getByRole('dialog', { name: 'Langue' })).toBeHidden();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.getByRole('link', { name: 'Écouter', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
    await page.waitForTimeout(500);
    await page.goto('/');
    await expect(tab(page, 'Couleurs')).toBeVisible();
    await expect(page.getByRole('button', { name: /^rose,/ })).toBeVisible();
  });

  test('order of the Listen tabs', async ({ page }) => {
    await page.goto('/reglages');
    await page.getByRole('button', { name: 'Move My mixes up' }).click();
    await page.getByRole('button', { name: 'Move My mixes up' }).click();
    await page.getByRole('button', { name: 'Move My mixes up' }).click();
    await expect(page.getByRole('button', { name: 'Move My mixes up' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Move My mixes down' })).toBeFocused();
    await page.getByRole('link', { name: 'Listen', exact: true }).click();
    await expect(page.getByRole('tab').first()).toHaveText(/My mixes/);
  });
});
