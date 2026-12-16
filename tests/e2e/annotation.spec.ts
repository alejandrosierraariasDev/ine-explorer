import { expect, test, type Page } from '@playwright/test';
import type { ChartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

// FACT-20: título y anotación del gráfico medidos en el navegador, con datos propios (no dependen del INE).
const chart = (ipc: number[], salarios: number[]): ChartData => ({
  years: ipc.map((_, i) => 2018 + i),
  series: [{ name: 'IPC', values: ipc }, { name: 'Salarios', values: salarios }],
});
/** El IPC sube más que los salarios en 2021, 2022 y 2023. */
const THREE_YEARS = chart([100, 101, 102, 104, 108, 112, 113], [100, 102, 104, 105, 106, 107, 112]);
/** Solo en 2022, en mitad del eje. */
const ONE_YEAR = chart([100, 100, 99.7, 102.7, 111.4, 115.3, 118.5], [100, 101.9, 101.5, 105.4, 110.2, 115.5, 119.9]);
/** Solo en el último año del eje (2024). */
const LAST_YEAR = chart([100, 101, 102, 103, 104, 105, 109], [100, 102, 104, 106, 108, 110, 111]);
const WIDTHS = [375, 768, 1280];

interface Box { left: number; right: number; top: number; bottom: number }
interface Measures {
  text: string; textBox: Box; markBox: Box; svgBox: Box; cardBox: Box;
  textContrast: number; markContrast: number; scrollWidth: number; yearX: Record<string, number>; labelX: Record<string, number>;
}

/** Geometría en px y contraste WCAG del texto y de la marca de la anotación frente al fondo de la tarjeta. */
const measure = (page: Page): Promise<Measures> =>
  page.evaluate(() => {
    const box = (e: Element): Box => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    const channel = (v: string): number => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (colour: string): number => {
      const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map(channel);
      return 0.2126 * Number(r) + 0.7152 * Number(g) + 0.0722 * Number(b);
    };
    const svg = document.querySelector('svg.chart') as SVGSVGElement;
    const card = svg.parentElement as HTMLElement;
    const against = luminance(getComputedStyle(card).backgroundColor);
    const contrast = (colour: string): number => (Math.max(luminance(colour), against) + 0.05) / (Math.min(luminance(colour), against) + 0.05);
    const text = svg.querySelector('.ann-t') as SVGTextElement;
    const mark = svg.querySelector('.ann') as SVGLineElement;
    const centre = (e: Element): number => (box(e).left + box(e).right) / 2;
    // Dónde cae cada año en el eje: en su punto de la serie. En pantallas estrechas el eje rotula solo algunos
    // años (FACT-27) y una etiqueta oculta no tiene posición, pero todos los años tienen su punto.
    const yearX: Record<string, number> = {};
    for (const p of svg.querySelectorAll('.point[data-series="IPC"]')) yearX[String(p.getAttribute('data-year'))] = centre(p);
    // Las etiquetas del eje que sí se pintan: cada una tiene que estar centrada en su año.
    const labelX: Record<string, number> = {};
    for (const t of svg.querySelectorAll('.axis-x')) {
      if (getComputedStyle(t).display !== 'none') labelX[String(t.textContent)] = centre(t);
    }
    return {
      text: String(text.textContent), textBox: box(text), markBox: box(mark), svgBox: box(svg), cardBox: box(card), yearX, labelX,
      textContrast: contrast(getComputedStyle(text).fill), markContrast: contrast(getComputedStyle(mark).stroke),
      scrollWidth: document.documentElement.scrollWidth,
    };
  });

async function open(page: Page, data: ChartData, width: number): Promise<Measures> {
  await page.setViewportSize({ width, height: 800 });
  await page.setContent(renderPage('frase', renderChart(data)));
  await expect(page.locator('svg.chart .ann-t')).toBeVisible();
  return measure(page);
}

function expectInsideChart(m: Measures, width: number): void {
  expect(m.textBox.left).toBeGreaterThanOrEqual(m.svgBox.left);
  expect(m.textBox.right).toBeLessThanOrEqual(m.svgBox.right);
  expect(m.textBox.bottom).toBeLessThanOrEqual(m.cardBox.bottom);
  expect(m.markBox.left).toBeGreaterThanOrEqual(m.svgBox.left);
  expect(m.markBox.right).toBeLessThanOrEqual(m.svgBox.right);
  expect(m.markBox.bottom).toBeLessThanOrEqual(m.textBox.top + 1);
  expect(m.scrollWidth).toBeLessThanOrEqual(width);
  expectLabelsOnTheirYear(m);
}

/** El eje tiene un punto por año (2018–2024) y rotula al menos el primero y el último; cada rótulo, sobre su año. */
function expectLabelsOnTheirYear(m: Measures): void {
  expect(Object.keys(m.yearX)).toEqual(['2018', '2019', '2020', '2021', '2022', '2023', '2024']);
  expect(Object.keys(m.labelX)).toEqual(expect.arrayContaining(['2018', '2024']));
  for (const [year, x] of Object.entries(m.labelX)) expect(Math.abs(x - Number(m.yearX[year]))).toBeLessThan(1.5);
}

for (const width of WIDTHS) {
  test(`la anotación de varios años cabe en el gráfico y su marca va del primer año al último (${width} px)`, async ({ page }) => {
    const m = await open(page, THREE_YEARS, width);
    expect(m.text).toBe('IPC sube más que salarios: 2021–2023');
    expectInsideChart(m, width);
    expect(Math.abs(m.markBox.left - Number(m.yearX['2021']))).toBeLessThan(1.5);
    expect(Math.abs(m.markBox.right - Number(m.yearX['2023']))).toBeLessThan(1.5);
    expect(m.textContrast).toBeGreaterThanOrEqual(4.5);
    expect(m.markContrast).toBeGreaterThanOrEqual(3);
  });

  test(`la marca de un solo año se ve y queda centrada en su año (${width} px)`, async ({ page }) => {
    const m = await open(page, ONE_YEAR, width);
    expect(m.text).toBe('IPC sube más que salarios en 2022');
    expectInsideChart(m, width);
    expect(m.markBox.right - m.markBox.left).toBeGreaterThanOrEqual(24);
    expect(Math.abs((m.markBox.left + m.markBox.right) / 2 - Number(m.yearX['2022']))).toBeLessThan(1.5);
    expect(m.markBox.left).toBeGreaterThan(Number(m.yearX['2021']));
    expect(m.markBox.right).toBeLessThan(Number(m.yearX['2023']));
    expect(m.markContrast).toBeGreaterThanOrEqual(3);
  });

  test(`la marca del último año se ve y no pasa del final del eje (${width} px)`, async ({ page }) => {
    const m = await open(page, LAST_YEAR, width);
    expect(m.text).toBe('IPC sube más que salarios en 2024');
    expectInsideChart(m, width);
    expect(m.markBox.right - m.markBox.left).toBeGreaterThanOrEqual(12);
    expect(Math.abs(m.markBox.right - Number(m.yearX['2024']))).toBeLessThan(1.5);
    expect(m.markBox.left).toBeGreaterThan(Number(m.yearX['2023']));
  });
}

test('el título es texto visible de la tarjeta y sigue a la tendencia; ni él ni la anotación reciben el foco', async ({ page }) => {
  await page.setContent(renderPage('frase', renderChart(THREE_YEARS, '', 'loss')));
  const title = page.locator('figure.chart-card figcaption');
  await expect(title).toBeVisible();
  await expect(title).toHaveText('Los salarios han perdido poder adquisitivo frente al IPC');
  const focusable = await page.evaluate(() => [...document.querySelectorAll('figcaption, .ann, .ann-t')].filter((e) => (e as HTMLElement).tabIndex >= 0 || e.hasAttribute('tabindex')));
  expect(focusable).toHaveLength(0);
  await page.setContent(renderPage('frase', renderChart(THREE_YEARS, '', 'gain')));
  await expect(page.locator('figure.chart-card figcaption')).toHaveText('Los salarios han ganado poder adquisitivo frente al IPC');
});
