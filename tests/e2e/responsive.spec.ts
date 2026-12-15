import { expect, test } from '@playwright/test';
import { renderChart } from '../../src/chart.render.js';
import { renderPage, renderStaleNotice } from '../../src/render.js';

const chart = renderChart({ years: [2020, 2021, 2022], series: [{ name: 'IPC', values: [100, 105, 110] }, { name: 'Salarios', values: [100, 102, 104] }] });
const html = renderPage('frase de prueba', chart, renderStaleNotice('octubre 2023'));

test.describe('360 px', () => {
  test.use({ viewport: { width: 360, height: 800 } });
  test('texto del gráfico >= 12 px y sin scroll horizontal', async ({ page }) => {
    await page.setContent(html);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const sizes = await page.$$eval('svg.chart text:not(.focus-info)', (ts) =>
      ts.map((t) => parseFloat(getComputedStyle(t).fontSize) * (t as SVGGraphicsElement).getScreenCTM()!.a));
    expect(sizes.length).toBeGreaterThan(0);
    for (const s of sizes) expect(s).toBeGreaterThanOrEqual(12);
  });
});

for (const width of [720, 1440]) {
  test(`aviso y elementos visibles a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.setContent(html);
    for (const sel of ['.notice', 'h1', '.phrase p', 'svg.chart', 'table']) await expect(page.locator(sel).first()).toBeVisible();
  });
}

test('eje Y con rejilla y etiquetas directas de serie ocultas al lector', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.setContent(html);
  const ticks = page.locator('svg.chart text.axis-y');
  expect(await ticks.count()).toBeGreaterThanOrEqual(3);
  await expect(page.locator('svg.chart line.grid')).toHaveCount(await ticks.count());
  await expect(page.locator('svg.chart .series-label')).toHaveText(['IPC', 'Salarios']);
  await expect(page.locator('svg.chart .series-label[aria-hidden="true"]')).toHaveCount(2);
  await expect(page.locator('svg.chart g.series .series-label')).toHaveCount(0);
});
