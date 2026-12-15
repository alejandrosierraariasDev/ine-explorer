import { expect, test, type Page } from '@playwright/test';
import type { ChartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage } from '../../src/render.js';

// FACT-19: tarjeta del gráfico, eje Y con rejilla, etiquetas directas, trazos y contraste, medidos en el navegador.
const series = (ipc: number[], salarios: number[]): ChartData => ({
  years: ipc.map((_, i) => 2024 + i),
  series: [{ name: 'IPC', values: ipc }, { name: 'Salarios', values: salarios }],
});
const APART = series([100, 101.6, 105], [100, 102.3, 105.8]);
const TOGETHER = series([100, 102, 104], [100, 101, 104.2]);
const DESKTOP = { width: 1280, height: 720 };
const MOBILE = { width: 360, height: 740 };

const open = (page: Page, data: ChartData): Promise<void> => page.setContent(renderPage('frase', renderChart(data)));

interface Rect { left: number; top: number; right: number; bottom: number }
interface Label { name: string; colour: string; lineColour: string; contrast: number; gap: number; rect: Rect }
interface Measures {
  card: string; body: string; token: string; cardRect: Rect;
  ticks: Array<{ text: string; offset: number; contrast: number }>;
  textContrasts: number[]; axisContrasts: number[]; lineContrasts: number[]; dashes: string[]; labels: Label[];
}

/** Mide en la página: colores calculados, razones de contraste WCAG contra la tarjeta y geometría en px. */
const measure = (page: Page): Promise<Measures> =>
  page.evaluate(() => {
    const css = (e: Element): CSSStyleDeclaration => getComputedStyle(e);
    const luminance = (colour: string): number => {
      const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map((v) => {
        const c = Number(v) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * Number(r) + 0.7152 * Number(g) + 0.0722 * Number(b);
    };
    const svg = document.querySelector('svg.chart') as SVGSVGElement;
    const cardEl = svg.parentElement as HTMLElement;
    const card = css(cardEl).backgroundColor;
    const contrast = (colour: string): number => {
      const [hi, lo] = [luminance(colour), luminance(card)].sort((a, b) => b - a);
      return (Number(hi) + 0.05) / (Number(lo) + 0.05);
    };
    const rect = (e: Element): Rect => {
      const r = e.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const all = (sel: string): Element[] => [...svg.querySelectorAll(sel)];
    const probe = document.createElement('i');
    probe.style.backgroundColor = 'var(--superficie)';
    document.body.append(probe);
    const token = css(probe).backgroundColor;
    probe.remove();
    const gridYs = all('line.grid').map((l) => rect(l).top);
    const ticks = all('text.axis-y').map((t) => {
      const r = rect(t);
      const mid = (r.top + r.bottom) / 2;
      return { text: t.textContent ?? '', offset: Math.min(...gridYs.map((y) => Math.abs(y - mid))), contrast: contrast(css(t).fill) };
    });
    const labels = all('.series-label').map((l) => {
      const group = l.parentElement as Element;
      const points = group.querySelectorAll('.point');
      const p = rect(points[points.length - 1] as Element);
      const r = rect(l);
      const gap = Math.hypot(Math.max(r.left - p.right, p.left - r.right, 0), Math.max(r.top - p.bottom, p.top - r.bottom, 0));
      const colour = css(l).fill;
      return { name: l.textContent ?? '', colour, lineColour: css(group.querySelector('polyline') as Element).stroke, contrast: contrast(colour), gap, rect: r };
    });
    return {
      card, body: css(document.body).backgroundColor, token, cardRect: rect(cardEl), ticks, labels,
      textContrasts: all('text').map((t) => contrast(css(t).fill)),
      axisContrasts: all('line.axis-line').map((l) => contrast(css(l).stroke)),
      lineContrasts: all('polyline').map((l) => contrast(css(l).stroke)),
      dashes: all('polyline').map((l) => css(l).strokeDasharray),
    };
  });

interface Axes { gridYs: number[]; axisX: Rect; axisY: Rect; tickRects: Rect[]; yearRects: Rect[] }

/** Geometría en px de la rejilla, de las líneas de los ejes y de sus textos. */
const axes = (page: Page): Promise<Axes> =>
  page.evaluate(() => {
    const rects = (sel: string): Rect[] =>
      [...document.querySelectorAll(`svg.chart ${sel}`)].map((e) => {
        const r = e.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      });
    const [axisX, axisY] = [rects('.axis-line-x')[0], rects('.axis-line-y')[0]] as [Rect, Rect];
    return { gridYs: rects('line.grid').map((r) => r.top), axisX, axisY, tickRects: rects('text.axis-y'), yearRects: rects('text.axis-x') };
  });

test.describe('escritorio', () => {
  test.use({ viewport: DESKTOP });

  test('la tarjeta usa el token de superficie, distinto del fondo del body', async ({ page }) => {
    await open(page, APART);
    const m = await measure(page);
    expect(m.card).toBe(m.token);
    expect(m.card).not.toBe(m.body);
    await expect(page.locator('figure.chart-card > svg.chart')).toHaveCount(1);
  });

  test('el eje Y tiene al menos 3 valores, cada uno sobre su línea de rejilla, con contraste ≥ 4,5', async ({ page }) => {
    await open(page, APART);
    const { ticks } = await measure(page);
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    for (const t of ticks) {
      expect(t.text).toMatch(/^\d+$/);
      expect(t.offset).toBeLessThanOrEqual(1);
      expect(t.contrast).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('una serie es continua y la otra discontinua; líneas, ejes y textos contrastan ≥ 3', async ({ page }) => {
    await open(page, APART);
    const m = await measure(page);
    expect(m.dashes[0]).toBe('none');
    expect(m.dashes[1]).not.toBe('none');
    expect(m.axisContrasts).toHaveLength(2);
    expect(m.textContrasts.length).toBeGreaterThanOrEqual(10);
    for (const c of [...m.lineContrasts, ...m.axisContrasts, ...m.textContrasts]) expect(c).toBeGreaterThanOrEqual(3);
  });

  test('el punto enfocado muestra un contorno además del trazo', async ({ page }) => {
    await open(page, APART);
    await page.locator('svg.chart .point').first().focus();
    const style = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement as Element);
      return { outline: s.outlineStyle, width: parseFloat(s.outlineWidth), stroke: parseFloat(s.strokeWidth) };
    });
    expect(style).toEqual({ outline: 'solid', width: 3, stroke: 3 });
  });

  test('las etiquetas y los valores de los ejes no entran en el árbol de accesibilidad', async ({ page }) => {
    await open(page, APART);
    const tree = await page.locator('svg.chart').ariaSnapshot();
    const names = ['IPC 2024: 100,0', 'IPC 2025: 101,6', 'IPC 2026: 105,0', 'Salarios 2024: 100,0', 'Salarios 2025: 102,3', 'Salarios 2026: 105,8'];
    const lines = tree.split('\n').map((l) => l.trim());
    expect(lines).toEqual(['- group "IPC frente a salarios, base 100 en 2024":', ...names.map((n) => `- 'img "${n}"'`)]);
  });
});

for (const [device, viewport] of [['escritorio', DESKTOP], ['móvil', MOBILE]] as const) {
  test(`${device}: el eje X queda por debajo de toda la rejilla y los años no pisan los valores del eje Y`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page, APART);
    const m = await axes(page);
    expect(m.gridYs.length).toBeGreaterThanOrEqual(3);
    expect(m.gridYs).toHaveLength(m.tickRects.length);
    for (const y of m.gridYs) expect(m.axisX.top).toBeGreaterThan(y + 1);
    expect(m.axisX.bottom - m.axisX.top).toBeLessThanOrEqual(1);
    expect(m.axisY.right - m.axisY.left).toBeLessThanOrEqual(1);
    expect(Math.abs(m.axisY.bottom - m.axisX.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(m.axisY.left - m.axisX.left)).toBeLessThanOrEqual(1);
    expect(m.yearRects).toHaveLength(3);
    for (const year of m.yearRects) {
      expect(year.top).toBeGreaterThanOrEqual(m.axisX.bottom);
      for (const tick of m.tickRects) expect(year.top >= tick.bottom || year.left >= tick.right).toBe(true);
    }
  });
}

for (const [device, viewport] of [['escritorio', DESKTOP], ['móvil', MOBILE]] as const) {
  for (const [caso, data] of [['finales separados', APART], ['finales juntos', TOGETHER]] as const) {
    test(`${device}, ${caso}: cada etiqueta está junto a su último punto, con su color, sin solaparse ni salirse`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await open(page, data);
      const { labels, cardRect } = await measure(page);
      expect(labels.map((l) => l.name)).toEqual(['IPC', 'Salarios']);
      for (const l of labels) {
        expect(l.gap).toBeLessThanOrEqual(24);
        expect(l.colour).toBe(l.lineColour);
        expect(l.contrast).toBeGreaterThanOrEqual(4.5);
        expect(l.rect.right).toBeLessThanOrEqual(cardRect.right);
        expect(l.rect.top).toBeGreaterThanOrEqual(cardRect.top);
      }
      const [a, b] = labels.map((l) => l.rect) as [Rect, Rect];
      expect(a.bottom <= b.top || b.bottom <= a.top).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  }
}

// Las series se recortan mientras se dibujan y hasta que el gráfico entra en pantalla; sus nombres, no.
test('antes de dibujarse el gráfico, las etiquetas de serie ya se ven: el recorte solo afecta a líneas y puntos', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const html = renderPage('frase', renderChart(APART));
  await page.setContent(html.replace('<section class="chart-section">', '<div style="height:3000px"></div><section class="chart-section">'));
  await expect(page.locator('svg.chart')).toHaveClass(/js-draw/);
  await expect(page.locator('svg.chart')).not.toHaveClass(/drawn/);
  const clips = await page.evaluate(() => {
    const clipped = (e: Element | null): boolean => e !== null && e.tagName !== 'svg' && (getComputedStyle(e).clipPath !== 'none' || clipped(e.parentElement));
    const all = (sel: string): boolean[] => [...document.querySelectorAll(`svg.chart ${sel}`)].map(clipped);
    return { labels: all('.series-label'), lines: all('polyline'), points: all('.point') };
  });
  expect(clips.labels).toEqual([false, false]);
  expect(clips.lines).toEqual([true, true]);
  expect(clips.points).toEqual([true, true, true, true, true, true]);
});

/**
 * AC-CHART-4-2: en una captura de la tarjeta pasada a gris, se mira el píxel de cada punto del recorrido de cada
 * serie. La continua está pintada en (casi) todo su recorrido y la discontinua solo a trozos. El píxel se busca
 * truncando la posición respecto al origen de la tarjeta, que aquí se coloca a propósito con decimales: la medida
 * tiene que aguantar ese desfase de hasta 1 px sin mirar los píxeles vecinos.
 */
const painted = async (page: Page, offset: number): Promise<number[]> => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // sin la animación de dibujado: la captura ve las líneas enteras
  const html = renderPage('frase', renderChart(APART));
  await page.setContent(html.replace('<section class="chart-section">', `<div style="height:${offset}px"></div><section class="chart-section">`));
  const card = page.locator('figure.chart-card');
  await card.scrollIntoViewIfNeeded();
  const png = (await card.screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, img.width, img.height).data;
    const gray = (x: number, y: number): number => {
      const i = (y * img.width + x) * 4;
      return 0.299 * Number(px[i]) + 0.587 * Number(px[i + 1]) + 0.114 * Number(px[i + 2]);
    };
    const origin = (document.querySelector('figure.chart-card') as Element).getBoundingClientRect();
    const background = gray(4, 4);
    return [...document.querySelectorAll<SVGPolylineElement>('svg.chart polyline')].map((line) => {
      const toScreen = line.getScreenCTM() as DOMMatrix;
      const length = line.getTotalLength();
      let hits = 0;
      let total = 0;
      for (let at = 0; at <= length; at += 0.5) {
        const p = line.getPointAtLength(at).matrixTransform(toScreen);
        total++;
        if (Math.abs(gray(Math.trunc(p.x - origin.x), Math.trunc(p.y - origin.y)) - background) > 80) hits++;
      }
      return hits / total;
    });
  }, png);
};

for (const [device, viewport] of [['escritorio', DESKTOP], ['tableta', { width: 768, height: 1024 }], ['móvil', MOBILE]] as const) {
  for (const offset of [0, 0.3, 0.6, 0.9]) {
    test(`${device}, tarjeta desplazada ${offset} px: en gris se distingue la serie continua de la discontinua`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const [solid, dashed] = (await painted(page, offset)) as [number, number];
      expect(solid).toBeGreaterThanOrEqual(0.98);
      expect(dashed).toBeGreaterThanOrEqual(0.3);
      expect(dashed).toBeLessThanOrEqual(0.7);
      expect(solid - dashed).toBeGreaterThanOrEqual(0.3);
    });
  }
}
