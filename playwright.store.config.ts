import { defineConfig } from '@playwright/test';
import baseConfig from './playwright.config';

// Captures de la fiche Google Play (pas des tests) : npm run screenshots:store. Voir tests/store/README.md.
// Mêmes réglages que les tests (navigateur, processeur), sur le build de production de l'appli.
export default defineConfig({
  ...baseConfig,
  testDir: './tests/store',
  timeout: 300_000,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: [['list']],
  projects: [{ name: 'store', testDir: './tests/store' }],
  webServer: Array.isArray(baseConfig.webServer) ? baseConfig.webServer[0] : baseConfig.webServer,
});
