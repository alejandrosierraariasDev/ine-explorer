import { expect, test, type Page } from '@playwright/test';
import { after } from '../baseline.js';
import type { ChartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

// FACT-27: los años del eje horizontal se leen sin pisarse, medidos en el navegador. Como el resto de la suite,
// la portada se monta con setContent (la app efímera de la fase de interfaz es estática, sin gráfico): la real,
// con las respuestas grabadas del INE, y otras con series más largas, que son las que aprietan el eje.
const span = (from: number, to: number): ChartData => {
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return { years, series: [{ name: 'IPC', values: years.map((_, i) => 100 + 2 * i) }, { name: 'Salarios', values: years.map((_, i) => 100 + 1.5 * i) }] };
};
const pageOf = (from: number, to: number): string => renderPage('frase', renderChart(span(from, to)));

interface Label { text: string; left: number; right: number; top: number; bottom: number }
interface Axis { shown: Label[]; inDom: number; dataYears: number[]; scrollWidth: number }

/** Las etiquetas del eje que se pintan (con caja en pantalla), de izquierda a derecha, y los años de los datos. */
const measure = (page: Page): Promise<Axis> =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll('svg.chart text.axis-x')];
    const shown = all
      .map((e) => ({ text: String(e.textContent), box: e.getBoundingClientRect(), style: getComputedStyle(e) }))
      .filter((l) => l.box.width > 0 && l.box.height > 0 && l.style.visibility === 'visible')
      .map((l) => ({ text: l.text, left: l.box.left, right: l.box.right, top: l.box.top, bottom: l.box.bottom }))
      .sort((a, b) => a.left - b.left);
    const dataYears = [...document.querySelectorAll('tbody th[scope="row"]')].map((th) => Number(th.textContent));
    return { shown, inDom: all.length, dataYears, scrollWidth: document.documentElement.scrollWidth };
  });

async function open(page: Page, html: string, width: number): Promise<Axis> {
  await page.setViewportSize({ width, height: 800 });
  await page.setContent(html);
  await expect(page.locator('svg.chart')).toBeVisible();
  return measure(page);
}

/** Separación horizontal entre cada etiqueta pintada y la siguiente (van en una sola línea, sin inclinar). */
function gaps(axis: Axis): number[] {
  return axis.shown.slice(1).map((label, i) => label.left - Number(axis.shown[i]?.right));
}

function expectReadable(axis: Axis, width: number): void {
  expect(axis.shown.length).toBeGreaterThanOrEqual(Math.min(2, axis.dataYears.length));
  for (const label of axis.shown) expect(label.text).toMatch(/^\d{4}$/);
  for (const gap of gaps(axis)) expect(gap).toBeGreaterThanOrEqual(1);
  const tops = axis.shown.map((l) => Math.round(l.top));
  expect(new Set(tops).size).toBe(1);
  const years = axis.shown.map((l) => Number(l.text));
  expect(years[0]).toBe(axis.dataYears[0]);
  expect(years.at(-1)).toBe(axis.dataYears.at(-1));
  expect([...years].sort((a, b) => a - b)).toEqual(years);
  for (const year of years) expect(axis.dataYears).toContain(year);
  expect(axis.scrollWidth).toBeLessThanOrEqual(width);
}

test.describe('portada real (respuestas grabadas del INE)', () => {
  let html: string;
  test.beforeAll(async () => {
    html = (await after()).toString('utf8');
  });
  for (const width of [375, 1280]) {
    test(`los años del eje no se pisan y van del primero al último de la serie a ${width} px`, async ({ page }) => {
      const axis = await open(page, html, width);
      expect(axis.dataYears.length).toBeGreaterThan(1);
      expectReadable(axis, width);
    });
  }
});

test.describe('serie 2018–2026, la que salía pegada («20182019202020212022…»)', () => {
  const html = pageOf(2018, 2026);

  for (const width of [320, 375, 640]) {
    test(`a ${width} px el eje enseña menos años, separados, con el primero y el último`, async ({ page }) => {
      const axis = await open(page, html, width);
      expect(axis.inDom).toBe(9);
      expectReadable(axis, width);
      expect(axis.shown.map((l) => l.text)).toEqual(['2018', '2020', '2022', '2024', '2026']);
    });
  }

  for (const width of [641, 768, 1280]) {
    test(`a ${width} px caben todos los años sin tocarse`, async ({ page }) => {
      const axis = await open(page, html, width);
      expectReadable(axis, width);
      expect(axis.shown.map((l) => Number(l.text))).toEqual(axis.dataYears);
    });
  }
});

test('una serie más larga (2010–2026) tampoco se pisa a 375 px ni a 1280 px', async ({ page }) => {
  const html = pageOf(2010, 2026);
  const narrow = await open(page, html, 375);
  expectReadable(narrow, 375);
  expect(narrow.shown.length).toBeLessThan(narrow.inDom);
  const wide = await open(page, html, 1280);
  expectReadable(wide, 1280);
  expect(wide.shown).toHaveLength(17);
});

test('los años que el eje no rotula en móvil siguen en la tabla de datos', async ({ page }) => {
  const axis = await open(page, pageOf(2018, 2026), 375);
  expect(axis.dataYears).toEqual([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
  await expect(page.locator('tbody tr')).toHaveCount(9);
});
