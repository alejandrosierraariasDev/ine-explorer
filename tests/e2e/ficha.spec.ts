import { expect, test, type Page } from '@playwright/test';
import { chartData } from '../../src/chart.js';
import { renderChart } from '../../src/chart.render.js';
import { renderPage, renderSources } from '../../src/render.js';
import type { SeriesSource } from '../../src/source.js';

const ipcV = [100, 103.2, 105.7, 107.2, 107.0, 104.53, 104.3, 106.4, 108.2, 109.0, 108.6];
const salV = [25000, 25100, 24900, 24700, 24600, 24800, 24700, 24900, 25100, 25300, 24500];
const toMap = (a: number[]): Map<number, number> => new Map(a.map((v, i) => [2010 + i, v]));

const ipc: SeriesSource = {
  series: 'ipc',
  operation: 'Índice de Precios de Consumo (IPC)',
  table: 'Índices nacionales: general y de grupos ECOICOP ver.2',
  url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=76125',
  filters: [{ group: 'Grupos ECOICOP ver.2', value: 'Índice general' }, { group: 'Tipo de dato', value: 'Índice' }],
  period: { label: 'octubre 2026', iso: '2026-10' },
};
const salarios: SeriesSource = {
  series: 'salarios',
  operation: 'Encuesta Trimestral de Coste Laboral (ETCL)',
  table: 'Coste laboral por trabajador, comunidad autónoma, sectores de actividad',
  url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=6030',
  filters: [{ group: 'Componentes del coste', value: 'Coste salarial total' }],
  period: { label: '2.º trimestre 2026', iso: '2026-Q2' },
};
const expected: Record<string, string[]> = {
  ipc: [ipc.operation, ipc.table, 'octubre 2026', 'Grupos ECOICOP ver.2: Índice generalTipo de dato: Índice'],
  salarios: [salarios.operation, salarios.table, '2.º trimestre 2026', 'Componentes del coste: Coste salarial total'],
};
const LABELS = ['Operación', 'Tabla', 'Último dato', 'Filtros'];

async function load(page: Page): Promise<void> {
  const data = chartData(toMap(ipcV), toMap(salV))!;
  await page.setContent(renderPage('x', renderChart(data, renderSources([ipc, salarios]))));
}

const token = (page: Page, name: string): Promise<string> =>
  page.evaluate((n) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${n})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);

function luminance(rgb: string): number {
  const [r, g, b] = rgb.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
    const c = Number(v) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

test('dos fichas, IPC y Salarios, con el fondo del token de superficie', async ({ page }) => {
  await load(page);
  const cards = page.locator('article.source');
  await expect(cards).toHaveCount(2);
  await expect(cards.locator('h2')).toHaveText(['IPC', 'Salarios']);
  const surface = await token(page, '--color-surface');
  const bgs = await cards.evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
  expect(bgs).toEqual([surface, surface]);
});

test('cada ficha tiene 4 pares etiqueta–valor con los valores exactos', async ({ page }) => {
  await load(page);
  for (const series of ['ipc', 'salarios']) {
    const card = page.locator(`article.source[data-series="${series}"]`);
    await expect(card.locator('dt')).toHaveText(LABELS);
    const values = await card.locator('dd').evaluateAll((els) => els.map((e) => e.textContent));
    expect(values).toEqual(expected[series]);
  }
});

test('los metadatos solo aparecen dentro de su ficha', async ({ page }) => {
  await load(page);
  const outside = await page.evaluate(() => {
    const clone = document.body.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('article.source, footer, style, script').forEach((e) => e.remove());
    return clone.textContent ?? '';
  });
  for (const series of ['ipc', 'salarios']) {
    const card = (await page.locator(`article.source[data-series="${series}"]`).textContent()) ?? '';
    for (const v of expected[series]!.slice(0, 3)) {
      expect(outside).not.toContain(v);
      expect(card.split(v)).toHaveLength(2);
    }
  }
});

test('enlaces de las fichas: color de acento, contraste AA y subrayado', async ({ page }) => {
  await load(page);
  const accent = await token(page, '--color-accent');
  const surface = await token(page, '--color-surface');
  const links = await page.locator('.source a').evaluateAll((els) =>
    els.map((e) => [getComputedStyle(e).color, getComputedStyle(e).textDecorationLine]),
  );
  expect(links).toHaveLength(2);
  for (const [color, deco] of links) {
    expect(color).toBe(accent);
    expect(deco).toBe('underline');
    expect(contrast(color!, surface)).toBeGreaterThanOrEqual(4.5);
  }
});

test('pie contentinfo tras las fichas, cita al INE y con contraste AA', async ({ page }) => {
  await load(page);
  const footer = page.getByRole('contentinfo');
  await expect(footer).toHaveCount(1);
  await expect(footer).toContainText('INE');
  const after = await page.evaluate(() => {
    const f = document.querySelector('footer')!;
    const follows = (e: Element | null): boolean => e !== null && (e.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    return follows(document.querySelector('article.source:last-of-type')) && follows(document.querySelector('main'));
  });
  expect(after).toBe(true);
  const colors = await footer.evaluate((e) => ({ fg: getComputedStyle(e).color, bg: getComputedStyle(e).backgroundColor }));
  expect(contrast(colors.fg, colors.bg)).toBeGreaterThanOrEqual(4.5);
});

test('los enlaces de las fichas se enfocan con Tab y muestran el foco', async ({ page }) => {
  await load(page);
  for (const series of ['ipc', 'salarios']) {
    const link = page.locator(`article.source[data-series="${series}"] a`);
    for (let i = 0; i < 80 && !(await link.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    expect(await link.evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe('none');
  }
});

test('el árbol de accesibilidad asocia cada etiqueta con su valor', async ({ page }) => {
  await load(page);
  const terms = page.locator('article.source dl dt');
  await expect(terms).toHaveCount(8);
  const ok = await page.locator('article.source dl > div.pair').evaluateAll((els) =>
    els.every((d) => d.children.length === 2 && d.children[0]!.tagName === 'DT' && d.children[1]!.tagName === 'DD'),
  );
  expect(ok).toBe(true);
  await expect(page.getByRole('term')).toHaveCount(8);
  await expect(page.getByRole('definition')).toHaveCount(8);
});

test('todos los enlaces de la portada muestran el anillo de foco de acento', async ({ page }) => {
  await load(page);
  const accent = await token(page, '--color-accent');
  const links = page.locator('a[href]');
  const count = await links.count();
  // 3 enlaces del nav de la cabecera (FACT-32) + 2 de tabla en las fichas + 2 de la única línea de fuente del pie
  // (FACT-26 quita la copia que había en la sección del gráfico) + el de la página «Relaciones» (FACT-42)
  // + el del Explorador al final del main (FACT-80) + el enlace «Portada» sobre la marca (FACT-107)
  expect(count).toBe(10);
  await page.keyboard.press('Tab');
  for (let i = 0; i < count; i++) {
    const link = links.nth(i);
    for (let n = 0; n < 40 && !(await link.evaluate((e) => e === document.activeElement)); n++) await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    const ring = await link.evaluate((e) => ({ style: getComputedStyle(e).outlineStyle, color: getComputedStyle(e).outlineColor, width: getComputedStyle(e).outlineWidth }));
    expect(ring).toEqual({ style: 'solid', color: accent, width: '3px' });
  }
});
