import { defineConfig } from 'playwright/test';
import { mode, targetURL } from './lib/contract.mjs';
const target = targetURL(process.env);
export default defineConfig({
  testDir: './tests', timeout: 45_000, expect: { timeout: 12_000 },
  fullyParallel: true, workers: 2, retries: 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'qa-results/results.json' }]],
  use: {
    ...(target ? { baseURL: target.href } : {}),
    ...(mode(process.env)==='readonly' && process.env.SARGIZE_QA_STORAGE_STATE ? { storageState: process.env.SARGIZE_QA_STORAGE_STATE } : {}),
    ...(process.env.SARGIZE_QA_CHROMIUM ? { launchOptions: { executablePath: process.env.SARGIZE_QA_CHROMIUM } } : {}),
    browserName: 'chromium', viewport: { width: 1440, height: 900 },
    serviceWorkers: 'block', locale: 'ru-RU', timezoneId: 'Europe/Moscow',
    screenshot: 'only-on-failure', trace: 'retain-on-failure', video: 'off',
    actionTimeout: 10_000, navigationTimeout: 20_000,
  }
});
