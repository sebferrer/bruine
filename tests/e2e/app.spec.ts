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
    await page.goto('/studio');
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
    await page.goto('/studio');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'Pause this mix' }).click();
    await expect(player(page)).toContainText('Studio, paused');
    await page.getByRole('button', { name: 'Play this mix' }).click();
    await expect(player(page)).toContainText('Studio, playing');
    await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.005);
  });

  test('velvet layers have a density setting', async ({ page }) => {
    await page.goto('/studio');
    await page.getByRole('button', { name: 'Add velvet' }).click();
    await expect(page.locator('b-layer-editor').first().getByLabel('Density')).toBeVisible();
  });

  test('both filters offer three slopes: sharp, medium, gentle', async ({ page }) => {
    await page.goto('/studio');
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
    await page.goto('/studio');
    await page.getByRole('button', { name: 'Add velvet' }).click();
    await page.getByRole('button', { name: /Change color or method: velvet/ }).click();
    await page.getByRole('dialog', { name: 'Color and method' }).getByRole('radio', { name: /Raindrops/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('b-layer-editor').first()).toContainText('Raindrops');
    await expect(page.locator('b-layer-editor').first().getByLabel('Density')).toBeVisible();
  });

  test('remove a layer, then undo', async ({ page }) => {
    await page.goto('/studio');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'Add grey' }).click();
    await page.getByRole('button', { name: 'Remove layer 2' }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(2);
  });

  test('export one minute as WAV', async ({ page }) => {
    await page.goto('/studio');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('button', { name: /Export as WAV/ }).click();
    // Curseur logarithmique de 10 s à 10 min : 438 sur 1000 tombe sur 1 min
    await page.getByRole('dialog', { name: 'Export as WAV' }).getByLabel('Duration').fill('438');
    await expect(page.getByRole('dialog', { name: 'Export as WAV' })).toContainText('1 min, 12 MB');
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
    await page.goto('/settings');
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
      await page.goto('/settings');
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
    await page.goto('/settings');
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
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Move My mixes up' }).click();
    await page.getByRole('button', { name: 'Move My mixes up' }).click();
    await page.getByRole('button', { name: 'Move My mixes up' }).click();
    await expect(page.getByRole('button', { name: 'Move My mixes up' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Move My mixes down' })).toBeFocused();
    await page.getByRole('link', { name: 'Listen', exact: true }).click();
    await expect(page.getByRole('tab').first()).toHaveText(/My mixes/);
  });
});

/** Le bouton retour d'Android, tel que l'appli le reçoit (crochet exposé sous automatisation). */
const back = (page: Page) => page.evaluate(() => (window as unknown as { bruineBack: () => void }).bruineBack());

test.describe('Android back button', () => {
  test('closes what is open, then goes back page by page, never further than Listen', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^brown,/ }).click();
    await player(page).getByRole('button', { name: 'Show brown full screen' }).click();
    const night = page.getByRole('dialog', { name: 'Night screen' });
    await expect(night).toBeVisible();
    await back(page);
    await expect(night).toBeHidden();
    await expect(page.getByRole('tab', { name: 'Colors' })).toBeVisible();

    await page.getByRole('link', { name: 'Studio' }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('button', { name: /^Language, / }).click();
    await expect(page.getByRole('dialog', { name: 'Language' })).toBeVisible();
    await back(page);
    await expect(page.getByRole('dialog', { name: 'Language' })).toBeHidden();
    await expect(page).toHaveURL(/\/settings$/);
    await back(page);
    await expect(page).toHaveURL(/\/studio$/);
    await back(page);
    await expect(page.getByRole('tab', { name: 'Colors' })).toBeVisible();
  });

  test('a sheet on top of another one closes first', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^pink,/ }).click();
    await adjustFromPlayer(page, 'pink');
    await page.getByRole('dialog', { name: 'pink' }).getByRole('button', { name: 'Export as WAV' }).click();
    await expect(page.getByRole('dialog', { name: 'Export as WAV' })).toBeVisible();
    await back(page);
    await expect(page.getByRole('dialog', { name: 'Export as WAV' })).toBeHidden();
    await expect(page.getByRole('dialog', { name: 'pink' })).toBeVisible();
    await back(page);
    await expect(page.getByRole('dialog', { name: 'pink' })).toBeHidden();
  });
});

test('night screen: touching the circle pauses, touching it again plays', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^brown,/ }).click();
  await player(page).getByRole('button', { name: 'Show brown full screen' }).click();
  const night = page.getByRole('dialog', { name: 'Night screen' });
  // Le cercle respire sans arrêt : on touche sans attendre qu'il soit immobile
  await night.locator('button.breath').click({ force: true });
  await expect(night.getByRole('button', { name: 'Play' })).toBeVisible();
  await night.locator('button.breath').click({ force: true });
  await expect(night.getByRole('button', { name: 'Pause' })).toBeVisible();
});

test.describe('studio', () => {
  /** Un geste au doigt sur la piste d'un curseur, d'un point à un autre (décalages en pixels). */
  async function swipe(page: Page, track: ReturnType<Page['locator']>, dx: number, dy: number): Promise<void> {
    const box = (await track.boundingBox())!;
    const x = box.x + box.width * 0.3;
    const y = box.y + box.height / 2;
    await track.evaluate(
      (el, { x, y, dx, dy }) => {
        const at = (type: string, cx: number, cy: number) =>
          el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy }));
        at('pointerdown', x, y);
        for (let i = 1; i <= 5; i++) at('pointermove', x + (dx * i) / 5, y + (dy * i) / 5);
        at('pointerup', x + dx, y + dy);
      },
      { x, y, dx, dy },
    );
  }

  test('scrolling over a slider does not move it; sliding along it does', async ({ page }) => {
    await page.goto('/studio');
    await page.getByRole('button', { name: 'Add pink' }).click();
    const volume = page.locator('b-layer-editor').first().locator('b-slider').first();
    const input = volume.getByLabel('Volume');
    const before = await input.inputValue();
    // Le doigt qui fait défiler la page passe sur le curseur
    await swipe(page, volume.locator('.track'), 3, -60);
    await expect(input).toHaveValue(before);
    // Un simple toucher ne change rien non plus
    await swipe(page, volume.locator('.track'), 0, 0);
    await expect(input).toHaveValue(before);
    // Un glissement horizontal, si
    await swipe(page, volume.locator('.track'), -60, 4);
    await expect(input).not.toHaveValue(before);
  });

  test('undo and redo, many steps back', async ({ page }) => {
    await page.goto('/studio');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'Add grey' }).click();
    const volume = page.locator('b-layer-editor').first().getByLabel('Volume');
    const initial = await volume.inputValue();
    await volume.fill('200');
    const undo = page.getByRole('button', { name: 'Undo the last change' });
    const redo = page.getByRole('button', { name: 'Redo' });
    await expect(redo).toBeDisabled();
    await undo.click();
    await expect(volume).toHaveValue(initial);
    await undo.click();
    await expect(page.locator('b-layer-editor')).toHaveCount(1);
    await redo.click();
    await expect(page.locator('b-layer-editor')).toHaveCount(2);
    await redo.click();
    await expect(volume).toHaveValue('200');
    await expect(redo).toBeDisabled();
    // Jusqu'au mélange vide
    await undo.click();
    await undo.click();
    await undo.click();
    await expect(page.getByRole('heading', { name: 'Compose a mix' })).toBeVisible();
    // « Repartir de zéro » s'annule aussi
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByRole('button', { name: 'More options' }).click();
    await page.getByRole('button', { name: /Start over/ }).click();
    await page.getByRole('button', { name: 'Yes' }).click();
    await expect(page.getByRole('heading', { name: 'Compose a mix' })).toBeVisible();
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(1);
  });
});

test('any sound can be exported, for a chosen duration', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^pink,/ }).click();
  await adjustFromPlayer(page, 'pink');
  await page.getByRole('dialog', { name: 'pink' }).getByRole('button', { name: 'Export as WAV' }).click();
  const sheet = page.getByRole('dialog', { name: 'Export as WAV' });
  await sheet.getByLabel('Duration').fill('0');
  await expect(sheet).toContainText('10 s');
  await sheet.getByLabel('Duration').fill('1000');
  await expect(sheet).toContainText('10 min');
  await sheet.getByLabel('Duration').fill('0');
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Export', exact: true }).click();
  const file = await download;
  const { statSync } = await import('node:fs');
  expect(statSync(await file.path()).size).toBe(44 + 10 * 48000 * 4);
});

test.describe('backup', () => {
  test('export the mixes and favorites to a JSON file', async ({ page }) => {
    await page.goto('/studio');
    await page.getByRole('button', { name: 'Add pink' }).click();
    await page.getByLabel('Mix name').fill('kept');
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('button', { name: /^kept,/ }).click();
    await adjustFromPlayer(page, 'kept');
    await page.getByRole('button', { name: 'Add to favorites' }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await page.goto('/settings');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export a backup' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^bruine-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const { readFileSync } = await import('node:fs');
    const data = JSON.parse(readFileSync(await file.path(), 'utf8'));
    expect(data.app).toBe('bruine');
    expect(data.mixes.map((m: { name: string }) => m.name)).toEqual(['kept']);
    expect(data.favorites).toEqual([`mix-${data.mixes[0].id}`]);
  });

  test('import a backup: new mixes and favorites are added, the rest is cleaned or ignored', async ({ page }) => {
    await page.goto('/settings');
    const backup = {
      app: 'bruine',
      kind: 'backup',
      version: 1,
      mixes: [
        {
          id: 'm1',
          name: 'from my old phone',
          createdAt: 1,
          updatedAt: 1,
          // Un volume hors limites et une source inconnue : nettoyés ou écartés
          layers: [
            { id: 'x', source: { kind: 'noise', color: 'brown', variant: 'leaky' }, gain: 7, lowpass: { on: true, freq: 99999 } },
            { id: 'y', source: { kind: 'tone', freq: 440 }, gain: 1 },
          ],
        },
        { id: 'bad', name: 'nothing usable', layers: [] },
      ],
      favorites: ['mix-m1', 'couleur-pink', 'does-not-exist'],
    };
    const input = page.locator('input[type=file]');
    await input.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await expect(page.getByRole('status').filter({ hasText: 'Backup imported' })).toHaveText(
      'Backup imported. Mixes added: 1. Favorites added: 2.',
    );
    await input.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await expect(page.getByRole('status').filter({ hasText: 'Nothing new' })).toBeVisible();
    await input.setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello": 1}') });
    await expect(page.getByRole('status').filter({ hasText: 'not a Bruine backup' })).toBeVisible();
    await page.getByRole('link', { name: 'Listen', exact: true }).click();
    await page.getByRole('tab', { name: 'Favorites' }).click();
    await expect(page.getByRole('tabpanel').getByRole('button', { name: /^from my old phone,/ })).toBeVisible();
    await expect(page.getByRole('tabpanel').getByRole('button', { name: /^pink,/ })).toBeVisible();
  });
});
