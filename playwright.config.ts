import { defineConfig, devices } from '@playwright/test';

// Suite e2e del producto: navega con rutas relativas a baseURL (la app efímera la fija QA_APP_URL).
// La medición de rendimiento frente a la base va en un proyecto propio que espera a que acabe el resto de la
// suite: mide tiempos de renderizado, y con otros tests compitiendo por la CPU la medida no sería fiable.
const PERFORMANCE = '**/render-budget.spec.ts';
const browser = { ...devices['Desktop Chrome'] };

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  // Trazas y capturas de los fallos, fuera de lo versionado (reports/ está en .gitignore).
  outputDir: 'reports/playwright-results',
  use: {
    baseURL: process.env.QA_APP_URL ?? 'http://localhost:8080/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: browser, testIgnore: PERFORMANCE },
    { name: 'rendimiento', use: browser, testMatch: PERFORMANCE, fullyParallel: false, dependencies: ['chromium'] },
  ],
});
