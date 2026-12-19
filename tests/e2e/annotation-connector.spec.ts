import { expect, test, type Page } from '@playwright/test';
import type { ChartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

// FACT-34 (REQ-GRAF-4): la guía de la nota «IPC sube más que salarios en 2022» va del punto del IPC de 2022 hasta
// el texto: su extremo libre toca el borde más cercano del texto (o queda a menos de 8 px) a cualquier ancho, porque
// el texto se pinta a un tamaño que cambia con el ancho del gráfico. Como el resto de la suite, la portada se monta
// con setContent: las respuestas grabadas del INE solo traen 2024–2026 (sin nota), así que se usa una serie
// 2018–2026 como la que publica el INE (nota en 2022, encima del punto) y otra en la que la nota baja bajo el punto.
const WIDTHS = [375, 768, 1280];
const MAX_GAP = 8;

const chart = (ipc: number[], salarios: number[]): ChartData => ({
  years: ipc.map((_, i) => 2018 + i),
  series: [{ name: 'IPC', values: ipc }, { name: 'Salarios', values: salarios }],
});
const LIKE_REAL = chart([100, 100.7, 100.4, 103.5, 112.2, 116.1, 119.4, 122.6, 126], [100, 101.9, 102.2, 105.4, 110.2, 115.5, 119.9, 124.3, 128.9]);
const AT_THE_TOP = chart([100, 100, 100, 100, 130, 130, 130], [100, 101, 102, 103, 104, 106, 108]);

interface Measures { guide: DOMRectJSON; text: DOMRectJSON; point: DOMRectJSON; y1: number; y2: number }
type DOMRectJSON = { left: number; right: number; top: number; bottom: number };

async function measure(page: Page, data: ChartData, width: number): Promise<Measures> {
  await page.setViewportSize({ width, height: 900 });
  await page.setContent(renderPage('frase', renderChart(data)));
  await expect(page.getByTestId('anotacion-2022')).toBeVisible();
  await expect(page.getByTestId('anotacion-conector')).toHaveCount(1);
  return page.evaluate(() => {
    const box = (e: Element): DOMRectJSON => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    const line = document.querySelector('[data-testid="anotacion-conector"]') as SVGLineElement;
    const m = line.getScreenCTM() as DOMMatrix;
    const end = (y: number): number => new DOMPoint(line.x1.baseVal.value, y).matrixTransform(m).y;
    return {
      guide: box(line),
      text: box(document.querySelector('[data-testid="anotacion-2022"] text') as Element),
      point: box(document.querySelector('[data-testid="punto-ipc"][data-anio="2022"]') as Element),
      y1: end(line.y1.baseVal.value),
      y2: end(line.y2.baseVal.value),
    };
  });
}

const cx = (b: DOMRectJSON): number => (b.left + b.right) / 2;
const cy = (b: DOMRectJSON): number => (b.top + b.bottom) / 2;

for (const width of WIDTHS) {
  test(`la guía llega al texto de la nota encima del punto de 2022 (${width} px)`, async ({ page }) => {
    const m = await measure(page, LIKE_REAL, width);
    expect(m.y2).toBeLessThan(m.y1);
    expect(Math.abs(m.y1 - cy(m.point))).toBeLessThan(1);
    // Encima del punto: el extremo libre está en el borde inferior del texto (sin hueco ni solape grande).
    expect(Math.abs(m.y2 - m.text.bottom)).toBeLessThan(MAX_GAP);
    expect(m.text.bottom).toBeLessThanOrEqual(cy(m.point));
    expect(Math.abs(cx(m.guide) - cx(m.point))).toBeLessThanOrEqual(1);
    expect(m.guide.bottom - m.guide.top).toBeGreaterThan(4);
  });

  test(`la guía llega al texto de la nota debajo del punto (${width} px)`, async ({ page }) => {
    const m = await measure(page, AT_THE_TOP, width);
    expect(m.y2).toBeGreaterThan(m.y1);
    expect(Math.abs(m.y1 - cy(m.point))).toBeLessThan(1);
    expect(Math.abs(m.y2 - m.text.top)).toBeLessThan(MAX_GAP);
    expect(m.text.top).toBeGreaterThanOrEqual(cy(m.point));
    expect(Math.abs(cx(m.guide) - cx(m.point))).toBeLessThanOrEqual(1);
  });
}
