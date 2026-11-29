import { expect, Page, test } from '@playwright/test';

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

test.describe('écouter', () => {
  test('toucher un cercle lance le son, le toucher encore le met en pause', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/');
    await page.getByRole('button', { name: /^rose,/ }).click();
    await expect(player(page)).toContainText('rose');
    await expect(player(page)).toContainText('En cours');
    await expect.poll(() => outputPeak(page), { timeout: 5000 }).toBeGreaterThan(0.005);

    await page.getByRole('button', { name: /^rose,/ }).click();
    await expect(player(page)).toContainText('En pause');
    // Après le fondu, le contexte audio est suspendu : plus aucun calcul, la batterie est épargnée
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { bruineAudio: { context: AudioContext } }).bruineAudio.context.state),
      )
      .toBe('suspended');
    expect(errors).toEqual([]);
  });

  test('passer d\'un son à l\'autre se fait sans couper', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^brun,/ }).click();
    await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.005);
    await page.getByRole('button', { name: /^cabine,/ }).click();
    await expect(player(page)).toContainText('cabine');
    expect(await outputPeak(page)).toBeGreaterThan(0.002);
  });

  test('les réglages d\'un son sont gardés après un rechargement', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^blanc,/ }).click();
    await page.getByRole('button', { name: /Réglages de blanc/ }).click();
    const sheet = page.getByRole('dialog', { name: 'blanc' });
    await expect(sheet).toBeVisible();
    await sheet.getByLabel('Adoucir les aigus').fill('300');
    await expect(sheet.locator('output').nth(1)).toContainText('au-dessus de');
    await page.waitForTimeout(500);
    await page.reload();
    await expect(player(page)).toContainText('blanc');
    await page.getByRole('button', { name: /Réglages de blanc/ }).click();
    await expect(page.getByRole('dialog', { name: 'blanc' }).locator('output').nth(1)).toContainText('au-dessus de');
  });

  test('minuterie : le décompte s\'affiche dans la barre', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^rose,/ }).click();
    await page.getByRole('button', { name: /^Minuterie/ }).click();
    await page.getByRole('dialog', { name: 'Minuterie' }).getByRole('radio', { name: '15 min' }).click();
    await expect(player(page)).toContainText('15 min');
  });
});

test.describe('atelier', () => {
  test('composer, garder dans Écouter, puis supprimer', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Ajouter du rose' }).click();
    await page.getByRole('button', { name: 'Ajouter du brun' }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(2);

    // La couleur affichée est bien celle de chaque couche
    await expect(page.locator('b-layer-editor').nth(0)).toContainText('rose');
    await expect(page.locator('b-layer-editor').nth(1)).toContainText('brun');

    // Couleur et façon se choisissent dans une feuille
    await page.getByRole('button', { name: /Changer la couleur ou la façon : rose/ }).click();
    await page.getByRole('dialog', { name: 'Couleur et façon' }).getByRole('radio', { name: /Voss-McCartney/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('b-layer-editor').first()).toContainText('Voss-McCartney');

    await page.getByLabel('Nom du mélange').fill('ma nuit');
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.locator('.status')).toContainText('dans les tiens');

    await page.getByRole('navigation').getByRole('link', { name: 'écouter' }).click();
    const mine = page.getByRole('region', { name: 'les tiens' });
    await mine.getByRole('button', { name: /^ma nuit,/ }).click();
    await expect(player(page)).toContainText('ma nuit');
    await page.getByRole('button', { name: /Réglages de ma nuit/ }).click();
    await page.getByRole('button', { name: 'Supprimer ce mélange' }).click();
    await page.getByRole('button', { name: 'oui' }).click();
    await expect(mine.getByRole('button', { name: /^ma nuit,/ })).toHaveCount(0);
  });

  test('dans l\'atelier, ce qu\'on règle s\'entend, même si un autre son jouait', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /^brun,/ }).click();
    await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.005);
    await page.getByRole('navigation').getByRole('link', { name: 'Atelier' }).click();
    await page.getByRole('button', { name: 'Ajouter du rose' }).click();
    await expect(player(page)).toContainText('Atelier, en cours');
    await page.waitForTimeout(800);
    const loud = await outputPeak(page);
    await page.locator('b-layer-editor').first().getByLabel('Volume').fill('20');
    await expect.poll(() => outputPeak(page)).toBeLessThan(loud / 4);
  });

  test('retirer une couche, puis annuler', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Ajouter du rose' }).click();
    await page.getByRole('button', { name: 'Ajouter du gris' }).click();
    await page.getByRole('button', { name: 'Retirer la couche 2' }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(1);
    await page.getByRole('button', { name: 'Annuler' }).click();
    await expect(page.locator('b-layer-editor')).toHaveCount(2);
  });

  test('exporter une minute en WAV', async ({ page }) => {
    await page.goto('/atelier');
    await page.getByRole('button', { name: 'Ajouter du rose' }).click();
    await page.getByRole('button', { name: "Plus d'options" }).click();
    await page.getByRole('button', { name: /Exporter en WAV/ }).click();
    await page.getByRole('radio', { name: /^1\s*min/ }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exporter', exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^bruine-.*\.wav$/);
    const path = await file.path();
    const { statSync, readFileSync } = await import('node:fs');
    expect(statSync(path).size).toBe(44 + 60 * 48000 * 4);
    expect(readFileSync(path).subarray(0, 4).toString()).toBe('RIFF');
  });
});

test.describe('comprendre', () => {
  test('le volet pédagogique n\'est chargé qu\'à la demande', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (r) => {
      if (r.resourceType() === 'script') scripts.push(r.url());
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    const before = scripts.length;
    await page.getByRole('navigation').getByRole('link', { name: 'comprendre' }).click();
    await expect(page.getByRole('heading', { name: 'La couleur des bruits' })).toBeVisible();
    expect(scripts.length).toBeGreaterThan(before);
  });

  test('toutes les leçons s\'ouvrent sans erreur', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/comprendre');
    const links = page.locator('ol.toc a, ul.toc a');
    await expect(links.first()).toBeVisible();
    const count = await links.count();
    expect(count).toBe(12);
    const hrefs = await links.evaluateAll((els) => els.map((e) => e.getAttribute('href')!));
    for (const href of hrefs) {
      await page.goto(href);
      await expect(page.locator('b-lesson h1')).not.toBeEmpty();
      await expect(page.locator('b-lesson figure').first()).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('une démo joue par le même moteur, et se met en pause quand on quitte la leçon', async ({ page }) => {
    await page.goto('/comprendre/bruit-rose');
    await page.getByRole('button', { name: 'écouter' }).first().click();
    await expect(player(page)).toContainText('Leçon, en cours');
    await expect.poll(() => outputPeak(page)).toBeGreaterThan(0.005);
    await page.getByRole('link', { name: 'sommaire' }).click();
    await expect(player(page)).toContainText('Leçon, en pause');
  });

  test('envoyer un exemple à l\'atelier', async ({ page }) => {
    await page.goto('/comprendre/passe-bas');
    await page.getByRole('button', { name: "envoyer à l'atelier" }).click();
    await expect(page).toHaveURL(/\/atelier$/);
    await expect(page.getByLabel('Nom du mélange')).toHaveValue('rose adouci');
    await expect(page.locator('b-layer-editor').first()).toContainText('Voss-McCartney');
  });
});

test('le thème sombre se choisit dans les réglages', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('link', { name: 'Réglages' }).click();
  await page.getByRole('radio', { name: 'Sombre' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
