import { defineConfig, devices } from '@playwright/test';
import {legacyBrowserSpecs} from './tests/helpers/legacyOperations.js';
const legacyOperations=process.env.PLAYWRIGHT_LEGACY_OPERATIONS==='1';
const legacyPatterns=legacyBrowserSpecs.map(name=>`**/${name}.spec.js`);

// Some browser fixtures import backend validators and invoice services.
process.env.OTP_REQUEST_MAX = '30';
process.env.OTP_REQUEST_WINDOW_MINUTES = '10';

const productionPreview = process.env.PLAYWRIGHT_PREVIEW === '1';
const port = legacyOperations ? (productionPreview ? 4176 : 4175) : (productionPreview ? 4174 : 4173);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  ...(legacyOperations?{testMatch:legacyPatterns}:{testIgnore:legacyPatterns}),
  outputDir: `test-results/${legacyOperations?'legacy-':''}${productionPreview?'production':'development'}`,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 2,
  reporter: [['list'], ['html', { outputFolder: `playwright-report/${legacyOperations?'legacy-':''}${productionPreview?'production':'development'}`, open: 'never' }]],
  timeout: 30_000,
  expect: { timeout: 7_500 },
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
      },
    },
  ],
  webServer: {
    command: `npm run ${productionPreview ? 'preview' : 'dev'} -- --host 127.0.0.1 --port ${port}${legacyOperations?' --config ../tests/helpers/viteLegacyOperations.config.js':''}`,
    cwd: './frontend',
    url: baseURL,
    reuseExistingServer: !productionPreview && !process.env.CI,
    timeout: 120_000,
  },
});
