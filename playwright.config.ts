import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: process.env.QA_APP_URL ?? 'http://localhost:8080' },
});
