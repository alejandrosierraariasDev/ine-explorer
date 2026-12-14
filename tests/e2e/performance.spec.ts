import { expect, test } from '@playwright/test';

// Rendimiento (AC-CHART-8-3): la portada deja una marca User Timing «chart-rendered» al pintar el gráfico,
// para medir su tiempo de renderizado. El presupuesto de bytes (≤ 1,10 × B) lo fija src/perf-budget.test.ts
// con datos fijos, porque los datos de la app efímera pueden variar.
test('la portada marca el renderizado del gráfico y sirve el HTML entero', async ({ page }) => {
  const response = await page.goto('./');
  expect(response?.status()).toBe(200);
  const body = await response!.body();
  expect(Number(response!.headers()['content-length'])).toBe(body.length);
  await expect(page.locator('svg.chart')).toBeVisible();
  const marks = await page.evaluate(() => performance.getEntriesByName('chart-rendered').map((e) => e.entryType));
  expect(marks).toEqual(['mark']);
});
