import { expect, test } from '@playwright/test';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

// Rendimiento (AC-CHART-8-3). La app efímera de la fase de interfaz es la web estática de dist, sin gráfico:
// por eso la portada con gráfico se monta aquí con setContent, como en el resto de la suite.
// El presupuesto de bytes (≤ 1,10 × B) lo fija src/perf-budget.test.ts con datos fijos.
const chart = renderChart({ years: [2024, 2025, 2026], series: [{ name: 'IPC', values: [100, 101.6, 105] }, { name: 'Salarios', values: [100, 102.3, 105.8] }] });

test('la portada con gráfico se pinta entera sin pedir nada más a la red', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.setContent(renderPage('frase', chart));
  await expect(page.locator('svg.chart')).toBeVisible();
  await expect(page.locator('svg.chart .point')).toHaveCount(6);
  await expect(page.locator('svg.chart .series-label')).toHaveText(['IPC', 'Salarios']);
  expect(requests).toEqual([]);
});
