import { defineConfig } from '@playwright/test';
import baseConfig from './playwright.config';

// Google Play listing screenshots (not tests): npm run screenshots:store. See tests/store/README.md.
// Same settings as the tests (browser, CPU), on the app's production build.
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
