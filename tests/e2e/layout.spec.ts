import { expect, test, type Page } from '@playwright/test';
import { chartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

const ipcV = [100, 103.2, 105.7, 107.2, 107.0, 104.53, 104.3, 106.4, 108.2, 109.0, 108.6];
const salV = [25000, 25100, 24900, 24700, 24600, 24800, 24700, 24900, 25100, 25300, 24500];
const toMap = (a: number[]): Map<number, number> => new Map(a.map((v, i) => [2010 + i, v]));

async function load(page: Page, filler = ''): Promise<void> {
  const html = renderPage('x', renderChart(chartData(toMap(ipcV), toMap(salV))!));
  await page.setContent(html.replace('<section class="chart-section">', `${filler}<section class="chart-section">`));
}

test.use({ viewport: { width: 1280, height: 800 } });

test('secciones en orden vertical', async ({ page }) => {
  await load(page);
  const y = async (sel: string): Promise<number> => (await page.locator(sel).boundingBox())!.y;
  const a = await y('section.headline');
  const b = await y('section.phrase');
  const c = await y('section.chart-section');
  expect(a).toBeLessThan(b);
  expect(b).toBeLessThan(c);
});

test('fuente en la sección del gráfico y tabla presente', async ({ page }) => {
  await load(page);
  const src = page.locator('section.chart-section p.chart-source');
  await src.scrollIntoViewIfNeeded();
  await expect(src).toBeVisible();
  await expect(page.locator('table')).toHaveCount(1);
});

test('tamaños de letra', async ({ page }) => {
  await load(page);
  const h1 = await page.locator('h1').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const body = await page.evaluate(() => parseFloat(getComputedStyle(document.body).fontSize));
  expect(h1).toBeGreaterThanOrEqual(40);
  expect(body).toBe(16);
});

test('reduce: sin animaciones', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await load(page, '<div style="height:3000px"></div>');
  await page.locator('svg.chart').scrollIntoViewIfNeeded();
  await expect(page.locator('svg.chart')).not.toHaveClass(/js-draw/);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('sin reduce: el gráfico se dibuja al entrar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await load(page, '<div style="height:3000px"></div>');
  await expect(page.locator('svg.chart')).not.toHaveClass(/drawn/);
  await page.locator('svg.chart').scrollIntoViewIfNeeded();
  await expect(page.locator('svg.chart')).toHaveClass(/drawn/);
  await expect
    .poll(() => page.locator('svg.chart polyline').first().evaluate((e) => getComputedStyle(e).strokeDashoffset))
    .toMatch(/^0(px)?$/);
});
