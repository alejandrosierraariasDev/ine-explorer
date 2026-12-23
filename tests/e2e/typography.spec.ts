import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import type { Fetcher } from '../../src/mcp.js';
import { fakeMcpConParo, longFixtures } from '../fake.js';

// FACT-31: tipografía de la portada (REQ-DIS-4 a REQ-DIS-8), medida en el navegador sobre la portada completa.
// La app efímera de la fase de interfaz es la web estática de dist, sin gráfico ni hoja de estilos, y con
// setContent el documento no tiene origen desde el que pedir las fuentes. Por eso este fichero arranca la
// aplicación de verdad (el mismo servidor de src/server.ts, con las respuestas grabadas del INE) en un puerto
// libre y navega a ella: así las fuentes se piden por la red, como las pedirá quien visite la portada.
// Hay dos aplicaciones: una con las respuestas grabadas de siempre (2024–2026) y otra con la serie larga real
// (2018–2026, la que se publica), que llena el gráfico de etiquetas y lleva la anotación.
const apps: Server[] = [];
let origin: string;
let longOrigin: string;

async function start(fetcher: Fetcher): Promise<string> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher });
  apps.push(app);
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

test.beforeAll(async () => {
  origin = await start(fakeMcpConParo());
  longOrigin = await start(fakeMcpConParo(longFixtures));
});
test.afterAll(() => {
  for (const app of apps) app.close();
});

/** Abre la portada y espera a que el navegador termine de cargar sus fuentes. */
async function open(page: Page, width = 1280, base = origin): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${base}/`);
  await expect(page.locator('svg.chart')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const families = (page: Page, selector: string): Promise<string[]> =>
  page.locator(selector).evaluateAll((els) => els.map((e) => getComputedStyle(e).fontFamily));
const first = (stack: string): string => String(stack.split(',')[0]).trim().replace(/["']/g, '');

test('el titular se pinta en Fraunces, fino, con interletra cerrada y tamaño en clamp()', async ({ page }) => {
  await open(page);
  const h1 = await page.locator('h1').evaluate((e) => {
    const cs = getComputedStyle(e);
    const rules = [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r): r is CSSStyleRule => r instanceof CSSStyleRule);
    const sizes = rules.filter((r) => e.matches(r.selectorText) && r.style.fontSize !== '').map((r) => r.style.fontSize);
    return { family: cs.fontFamily, weight: Number(cs.fontWeight), tracking: parseFloat(cs.letterSpacing) / parseFloat(cs.fontSize), size: parseFloat(cs.fontSize), sizes };
  });
  expect(first(h1.family)).toBe('Fraunces');
  expect(await page.evaluate(() => document.fonts.check('300 48px Fraunces'))).toBe(true);
  expect(h1.weight).toBeGreaterThanOrEqual(300);
  expect(h1.weight).toBeLessThanOrEqual(400);
  expect(h1.tracking).toBeGreaterThanOrEqual(-0.04);
  expect(h1.tracking).toBeLessThanOrEqual(-0.02);
  expect(h1.sizes).toHaveLength(1);
  expect(h1.sizes[0]).toContain('clamp(');
  expect(h1.size).toBe(48);
});

test('el texto, la tabla, las fichas y el gráfico usan Geist; solo se declaran Fraunces y Geist, y las dos se cargan', async ({ page }) => {
  await open(page);
  for (const selector of ['[data-testid="descripcion"]', 'table', 'td', '[data-testid="ficha-ipc"]', '[data-testid="ficha-cifra"]', '[data-testid="eje-etiqueta"]', '[data-testid="marca"]', 'footer']) {
    const stacks = await families(page, selector);
    expect(stacks.length).toBeGreaterThan(0);
    for (const stack of stacks) expect(first(stack)).toBe('Geist');
  }
  const faces = await page.evaluate(() => [...document.fonts].map((f) => ({ family: f.family.replace(/["']/g, ''), status: f.status, display: f.display })));
  expect(faces).toEqual([
    { family: 'Fraunces', status: 'loaded', display: 'swap' },
    { family: 'Geist', status: 'loaded', display: 'swap' },
  ]);
  // Todo lo que se ve usa una de las dos familias: no queda ningún elemento con la fuente por defecto del navegador.
  const used = await page.evaluate(() => [...new Set([...document.querySelectorAll('body *')].map((e) => getComputedStyle(e).fontFamily))]);
  expect(used.map(first).sort((a, b) => a.localeCompare(b))).toEqual(['Fraunces', 'Geist']);
});

test('las fuentes se piden al propio sitio y la portada no pide nada a otro dominio', async ({ page }) => {
  const requests: Array<{ url: string; type: string }> = [];
  const problems: string[] = [];
  page.on('request', (r) => requests.push({ url: r.url(), type: r.resourceType() }));
  page.on('requestfailed', (r) => problems.push(`falla ${r.url()}`));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  await open(page);
  const fonts = requests.filter((r) => r.type === 'font' || /\.(woff2?|ttf|otf)(\?|$)/.test(r.url));
  expect(fonts.map((r) => r.url).sort((a, b) => a.localeCompare(b))).toEqual([`${origin}/fonts/fraunces.woff2`, `${origin}/fonts/geist.woff2`]);
  expect(requests.filter((r) => new URL(r.url).origin !== origin)).toEqual([]);
  expect(problems).toEqual([]);
});

test('todas las cifras son tabulares: dato clave, tabla, fichas y ejes', async ({ page }) => {
  await open(page);
  for (const selector of ['[data-testid="dato-clave"]', 'tbody th', 'tbody td', '[data-testid="ficha-cifra"]', '[data-testid="eje-etiqueta"]', '[data-testid="eje-x-anio"]']) {
    const values = await page.locator(selector).evaluateAll((els) => els.map((e) => getComputedStyle(e).fontVariantNumeric));
    expect(values.length).toBeGreaterThan(0);
    for (const value of values) expect(value).toBe('tabular-nums');
  }
});

test('a 1280 px el cuerpo tiene dos tamaños en escala modular de razón 1,25 y el dato clave destaca por encima', async ({ page }) => {
  await open(page);
  const sizes = await page.evaluate(() => {
    const withText = [...document.querySelectorAll('*')].filter((e) => e.tagName !== 'H1' && [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== ''));
    return [...new Set(withText.map((e) => parseFloat(getComputedStyle(e).fontSize)))].sort((a, b) => a - b);
  });
  // FACT-33: el dato clave es ahora el protagonista (72 px a 1280): sale de la escala del cuerpo y es el texto mayor tras el titular.
  expect(sizes.slice(0, 2)).toEqual([12.8, 16]);
  expect(sizes).toHaveLength(3);
  expect(sizes[2]).toBeGreaterThan(40);
  for (let i = 1; i < 2; i++) {
    const ratio = Number(sizes[i]) / Number(sizes[i - 1]);
    expect(ratio).toBeGreaterThanOrEqual(1.2);
    expect(ratio).toBeLessThanOrEqual(1.3);
  }
  // La cifra clave es el texto más grande del cuerpo, y el del gráfico el más pequeño.
  expect(await page.getByTestId('dato-clave').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(sizes[2]);
  expect(await page.getByTestId('eje-etiqueta').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(sizes[0]);
});

interface Painted {
  text: string;
  chart: boolean;
  declared: number;
  painted: number;
}

/**
 * Tamaño con que se ve cada texto del cuerpo (todo menos el titular). El del gráfico está en unidades del viewBox
 * y el SVG lo amplía o reduce con la tarjeta: lo que se ve es el tamaño declarado por la escala de su matriz de
 * pantalla. Fuera del gráfico la escala es 1.
 */
const paintedSizes = (page: Page): Promise<Painted[]> =>
  page.evaluate(() => {
    const own = (e: Element): string => [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join('').trim();
    const skipped = new Set(['h1', 'style', 'script']);
    const shown = [...document.querySelectorAll('body *')].filter((e) => !skipped.has(e.tagName.toLowerCase()) && own(e) !== '' && getComputedStyle(e).display !== 'none');
    return shown.map((e) => {
      const declared = parseFloat(getComputedStyle(e).fontSize);
      const m = e instanceof SVGGraphicsElement ? e.getScreenCTM() : null;
      const scale = m === null ? 1 : Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
      return { text: own(e), chart: e.closest('svg') !== null, declared, painted: declared * scale };
    });
  });
const distinct = (values: number[]): number[] => [...new Set(values.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);

// Lo que se ve, no solo lo declarado: a cada ancho y con cada juego de datos, el cuerpo se pinta con tres tamaños.
for (const [name, base] of [['datos grabados', (): string => origin], ['serie larga real', (): string => longOrigin]] as const) {
  for (const width of [360, 375, 768, 1280]) {
    test(`${width} px, ${name}: el cuerpo se ve con tres tamaños de letra (12,8 y 16 px y el del dato clave) y el gráfico usa el pequeño`, async ({ page }) => {
      await open(page, width, base());
      const sizes = await paintedSizes(page);
      const chart = sizes.filter((s) => s.chart);
      expect(chart.length).toBeGreaterThanOrEqual(8);
      expect(sizes.length).toBeGreaterThan(chart.length + 20);
      expect(distinct(sizes.map((s) => s.painted)).slice(0, 2)).toEqual([12.8, 16]);
      expect(distinct(sizes.map((s) => s.painted))).toHaveLength(3);
      // Ejes, nombres de serie y anotación: todo el texto del gráfico mide lo mismo, el tamaño pequeño de la escala.
      expect(distinct(chart.map((s) => s.painted))).toEqual([12.8]);
      expect(chart.map((s) => s.text)).toEqual(expect.arrayContaining(['IPC', 'Salarios', '2026']));
      // Fuera del gráfico solo hay texto base y la cifra clave, que es el único texto grande.
      expect(distinct(sizes.filter((s) => !s.chart).map((s) => s.painted)).slice(0, 1)).toEqual([16]);
      const hero = Math.max(...sizes.map((s) => s.painted));
      expect(hero).toBeGreaterThanOrEqual(56);
      expect(sizes.filter((s) => s.painted === hero).map((s) => s.text)).toEqual([await page.getByTestId('dato-clave').innerText()]);
      const steps = distinct(sizes.map((s) => s.painted));
      expect(Number(steps[1]) / Number(steps[0])).toBeCloseTo(1.25, 5);
    });
  }

  test(`1280 px, ${name}: el gráfico se pinta a escala 1, así que el tamaño declarado de cada texto es el que se ve`, async ({ page }) => {
    await open(page, 1280, base());
    const sizes = await paintedSizes(page);
    for (const s of sizes) expect(Math.abs(s.painted - s.declared)).toBeLessThan(0.01);
    // Desde FACT-33 el tercer tamaño es el del dato clave protagonista (--font-size-hero), no los 20 px de antes.
    const hero = await page.getByTestId('dato-clave').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(hero).toBeGreaterThanOrEqual(56);
    expect(distinct(sizes.map((s) => s.declared))).toEqual([12.8, 16, hero]);
    const svg = await page.locator('svg.chart').evaluate((e) => ({ width: e.getBoundingClientRect().width, viewBox: (e as SVGSVGElement).viewBox.baseVal.width }));
    expect(svg.width).toBe(svg.viewBox);
    // Centrado en su tarjeta: el mismo hueco a cada lado.
    const gaps = await page.locator('svg.chart').evaluate((e) => {
      const card = (e.parentElement as Element).getBoundingClientRect();
      const box = e.getBoundingClientRect();
      return [box.left - card.left, card.right - box.right];
    });
    expect(Math.abs(Number(gaps[0]) - Number(gaps[1]))).toBeLessThan(1);
  });
}

test('la serie larga real llena el gráfico: 2018–2026 en el eje y la anotación del IPC', async ({ page }) => {
  await open(page, 1280, longOrigin);
  await expect(page.locator('svg.chart .axis-x')).toHaveText(['2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026']);
  await expect(page.locator('svg.chart .ann-t')).toHaveText('IPC sube más que salarios en 2022');
});

for (const [name, base, width] of [
  ['datos grabados', (): string => origin, 375],
  ['datos grabados', (): string => origin, 768],
  ['datos grabados', (): string => origin, 1280],
  ['serie larga real', (): string => longOrigin, 360],
  ['serie larga real', (): string => longOrigin, 375],
  ['serie larga real', (): string => longOrigin, 768],
  ['serie larga real', (): string => longOrigin, 1280],
] as const) {
  test(`${width} px, ${name}, con las fuentes ya cargadas: nada desborda y el texto del gráfico cabe en su tarjeta`, async ({ page }) => {
    await open(page, width, base());
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const boxes = await page.evaluate(() => {
      const card = (document.querySelector('figure.chart-card') as Element).getBoundingClientRect();
      const texts = [...document.querySelectorAll('svg.chart text')].filter((t) => (t.textContent ?? '') !== '' && getComputedStyle(t).display !== 'none');
      return texts.map((t) => {
        const r = t.getBoundingClientRect();
        return { text: t.textContent, inside: r.left >= card.left && r.right <= card.right && r.top >= card.top && r.bottom <= card.bottom, height: r.height };
      });
    });
    expect(boxes.length).toBeGreaterThanOrEqual(8);
    expect(boxes.filter((b) => !b.inside)).toEqual([]);
    const title = (await page.locator('h1').boundingBox()) as { x: number; width: number };
    expect(title.x + title.width).toBeLessThanOrEqual(width);
  });
}

test('la web publicada lleva las fuentes en su carpeta fonts/', async ({ request }) => {
  for (const name of ['fraunces.woff2', 'geist.woff2']) {
    const response = await request.get(`./fonts/${name}`);
    expect(response.status()).toBe(200);
    expect((await response.body()).subarray(0, 4).toString('latin1')).toBe('wOF2');
  }
});
