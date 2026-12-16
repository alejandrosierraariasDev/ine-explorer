import { expect, test, type Page } from '@playwright/test';
import type { ChartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

// FACT-28: la nota va pegada a su punto, dentro del gráfico, entera y sin rayas sueltas debajo. Se mide por las
// marcas de prueba (data-testid) en el navegador. Como el resto de la suite, la portada se monta con setContent
// (la app efímera de la fase de interfaz es estática, sin gráfico). Las respuestas grabadas del INE (tests/fixtures)
// solo traen 2024–2026 y en esos años no hay nota, así que la portada se monta con una serie 2018–2026 como la
// que muestra la app con el INE real (la nota cae en 2022), y con dos casos más apretados: el punto en lo más
// alto y en el borde derecho del gráfico.
const NOTE = 'IPC sube más que salarios en 2022';
const WIDTHS = [375, 1280];

const chart = (ipc: number[], salarios: number[]): ChartData => ({
  years: ipc.map((_, i) => 2018 + i),
  series: [{ name: 'IPC', values: ipc }, { name: 'Salarios', values: salarios }],
});
/** Como la portada con el INE real: nueve años y el IPC solo sube más que los salarios en 2022. */
const LIKE_REAL = chart([100, 100.7, 100.4, 103.5, 112.2, 116.1, 119.4, 122.6, 126], [100, 101.9, 102.2, 105.4, 110.2, 115.5, 119.9, 124.3, 128.9]);
/** El punto de la nota es el más alto del gráfico: la nota no cabe encima y va debajo de él. */
const AT_THE_TOP = chart([100, 100, 100, 100, 130, 130, 130], [100, 101, 102, 103, 104, 106, 108]);
/** El punto de la nota es el último del eje: la nota se centra hacia dentro para no salirse por la derecha. */
const AT_THE_END = chart([100, 101, 102, 103, 109], [100, 102, 104, 106, 107]);

interface Box { left: number; right: number; top: number; bottom: number }
interface Stroke { tag: string; cls: string; box: Box }
interface Measures {
  counts: number[]; text: string; chars: Box[]; note: Box; guide: Box; point: Box; chart: Box; card: Box; axisY: number;
  clipped: boolean; scrollWidth: number; strokes: Stroke[];
}

const measure = (page: Page): Promise<Measures> =>
  page.evaluate(() => {
    const box = (e: Element | DOMRect): Box => {
      const r = e instanceof Element ? e.getBoundingClientRect() : e;
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    const one = (id: string): Element => document.querySelector(`[data-testid="${id}"]`) as Element;
    const ids = ['grafico', 'nota-ipc-2022', 'punto-ipc-2022', 'tarjeta-grafico'];
    const note = one('nota-ipc-2022');
    const text = note.querySelector('text') as SVGTextElement;
    const chars = Array.from({ length: text.getNumberOfChars() }, (_, i) => {
      const e = text.getExtentOfChar(i);
      const m = text.getScreenCTM() as DOMMatrix;
      const a = new DOMPoint(e.x, e.y).matrixTransform(m);
      const b = new DOMPoint(e.x + e.width, e.y + e.height).matrixTransform(m);
      return { left: a.x, right: b.x, top: a.y, bottom: b.y };
    });
    // Un recorte por algún antecesor (overflow distinto de visible o clip-path) cortaría la nota aunque su caja quepa.
    let clipped = false;
    for (let e: Element | null = note; e !== null && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (e !== note && e.tagName !== 'svg' && s.overflow !== 'visible') clipped = true;
      if (s.clipPath !== 'none') clipped = true;
    }
    const strokes = [...document.querySelectorAll('line,polyline,path,rect,circle,hr')]
      .filter((e) => e.getBoundingClientRect().width + e.getBoundingClientRect().height > 0)
      .map((e) => ({ tag: e.tagName, cls: String(e.getAttribute('class')), box: box(e) }));
    return {
      counts: ids.map((id) => document.querySelectorAll(`[data-testid="${id}"]`).length),
      text: String(text.textContent), chars, note: box(note), guide: box(note.querySelector('line') as Element),
      point: box(one('punto-ipc-2022')), chart: box(one('grafico')), card: box(one('tarjeta-grafico')),
      axisY: box(document.querySelector('.axis-line-x') as Element).top,
      clipped, scrollWidth: document.documentElement.scrollWidth, strokes,
    };
  });

async function open(page: Page, html: string, width: number): Promise<Measures> {
  await page.setViewportSize({ width, height: 800 });
  await page.setContent(html);
  await expect(page.getByTestId('nota-ipc-2022')).toBeVisible();
  return measure(page);
}

const inside = (inner: Box, outer: Box): void => {
  expect(inner.left).toBeGreaterThanOrEqual(outer.left);
  expect(inner.right).toBeLessThanOrEqual(outer.right);
  expect(inner.top).toBeGreaterThanOrEqual(outer.top);
  expect(inner.bottom).toBeLessThanOrEqual(outer.bottom);
};
const centre = (b: Box): { x: number; y: number } => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });

/** Los tres criterios, sobre una portada cualquiera: nota dentro y pegada al punto, entera, y nada suelto debajo. */
function expectNoteOnItsPoint(m: Measures, text: string, width: number): void {
  expect(m.counts).toEqual([1, 1, 1, 1]);
  // REQ-NOTA-3: el texto completo, y cada uno de sus caracteres, dentro del gráfico y de la tarjeta, sin recorte.
  expect(m.text).toBe(text);
  expect(m.chars).toHaveLength(text.length);
  for (const c of m.chars) {
    expect(c.right - c.left).toBeGreaterThanOrEqual(0);
    inside(c, m.chart);
    inside(c, m.card);
  }
  expect(m.clipped).toBe(false);
  expect(m.scrollWidth).toBeLessThanOrEqual(width);
  // REQ-NOTA-1: la nota entera (texto y guía) dentro del gráfico, por encima del eje X, y unida a su punto.
  inside(m.note, m.chart);
  expect(m.note.bottom).toBeLessThanOrEqual(m.axisY);
  const p = centre(m.point);
  expect(Math.abs(centre(m.guide).x - p.x)).toBeLessThan(1.5);
  expect(m.guide.top).toBeLessThanOrEqual(p.y + 1);
  expect(m.guide.bottom).toBeGreaterThanOrEqual(p.y - 1);
  expect(m.note.left).toBeLessThanOrEqual(p.x + 1);
  expect(m.note.right).toBeGreaterThanOrEqual(p.x - 1);
  // REQ-NOTA-2: ningún trazo de la página queda por debajo del gráfico ni fuera de él.
  for (const s of m.strokes) inside(s.box, { left: m.chart.left - 1, right: m.chart.right + 1, top: m.chart.top - 1, bottom: m.chart.bottom + 1 });
  expect(m.strokes.filter((s) => s.cls === 'ann')).toHaveLength(1);
}

for (const width of WIDTHS) {
  test(`serie como la real: la nota está entera junto al punto del IPC de 2022, dentro del gráfico (${width} px)`, async ({ page }) => {
    const m = await open(page, renderPage('frase', renderChart(LIKE_REAL)), width);
    expectNoteOnItsPoint(m, NOTE, width);
    // Con una serie como la real la nota cabe encima de su punto.
    expect(m.note.top).toBeLessThan(centre(m.point).y);
    expect(await page.getByTestId('punto-ipc-2022').getAttribute('data-year')).toBe('2022');
    expect(await page.getByTestId('punto-ipc-2022').getAttribute('data-series')).toBe('IPC');
  });

  test(`punto en lo más alto: la nota baja bajo el punto y sigue dentro del gráfico (${width} px)`, async ({ page }) => {
    const m = await open(page, renderPage('frase', renderChart(AT_THE_TOP)), width);
    expectNoteOnItsPoint(m, NOTE, width);
    expect(m.note.bottom).toBeGreaterThan(centre(m.point).y);
  });

  test(`punto en el borde derecho: la nota no se sale del gráfico (${width} px)`, async ({ page }) => {
    const m = await open(page, renderPage('frase', renderChart(AT_THE_END)), width);
    expectNoteOnItsPoint(m, NOTE, width);
  });
}
