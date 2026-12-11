import { defineConfig, devices } from '@playwright/test';

// Suite e2e del producto: navega con rutas relativas a baseURL (la app efímera la fija QA_APP_URL).
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: process.env.QA_APP_URL ?? 'http://localhost:8080/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
