import { defineConfig } from '@playwright/test';
import { execFileSync } from 'child_process';
import { cpus } from 'os';

// Same rules as Life Notes: at most 3 browsers in parallel, and 7 threads out of 12 for everything the runner
// starts (about 80% of the CPU with the rest of the machine).
const PORT = 4310;
/** The website (dist/web, npm run build:web). */
const WEB_PORT = 4312;
const UNIT_ONLY = process.argv.some((a) => a === '--project=unit') ||
  process.argv.join(' ').includes('--project unit');
export const TEST_WORKERS = Number(process.env['PW_WORKERS']) || 3;
export const TEST_CPU_THREADS = Math.min(
  cpus().length,
  Number(process.env['PW_CPU_THREADS']) || Math.max(1, Math.floor(cpus().length * 0.6)),
);
if (process.platform === 'win32' && !process.env['PW_CPU_LIMITED']) {
  process.env['PW_CPU_LIMITED'] = String(TEST_CPU_THREADS);
  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `(Get-Process -Id ${process.pid}).ProcessorAffinity = ${2 ** TEST_CPU_THREADS - 1}`],
      { stdio: 'ignore' },
    );
  } catch {
    // Better no cap than no tests
  }
}

const phone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: TEST_WORKERS,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'tests/report' }]],
  outputDir: 'tests/results',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env['PW_CHANNEL'] ?? 'chrome',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  projects: [
    // Audio engine and pure logic, in Node (no browser)
    { name: 'unit', testDir: './tests/unit' },
    // User journeys in the app, on the production build
    { name: 'e2e', testDir: './tests/e2e', use: phone },
    // The website: home page, then the app in the browser
    { name: 'web', testDir: './tests/web', use: { ...phone, baseURL: `http://localhost:${WEB_PORT}` } },
  ],
  // The engine tests do not need the build
  webServer: UNIT_ONLY
    ? undefined
    : [
        {
          command: `node tests/support/serve.mjs ${PORT}`,
          url: `http://localhost:${PORT}`,
          reuseExistingServer: !process.env['CI'],
          timeout: 30_000,
        },
        {
          command: `node tests/support/serve.mjs ${WEB_PORT} dist/web`,
          url: `http://localhost:${WEB_PORT}`,
          reuseExistingServer: !process.env['CI'],
          timeout: 30_000,
        },
      ],
});
