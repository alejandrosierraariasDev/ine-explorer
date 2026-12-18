import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp } from '../fake.js';

// FACT-31: tipografía de la portada (REQ-DIS-4 a REQ-DIS-8), medida en el navegador sobre la portada completa.
// La app efímera de la fase de interfaz es la web estática de dist, sin gráfico ni hoja de estilos, y con
// setContent el documento no tiene origen desde el que pedir las fuentes. Por eso este fichero arranca la
// aplicación de verdad (el mismo servidor de src/server.ts, con las respuestas grabadas del INE) en un puerto
// libre y navega a ella: así las fuentes se piden por la red, como las pedirá quien visite la portada.
let app: Server;
let origin: string;

test.beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp().fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  app.close();
});

/** Abre la portada y espera a que el navegador termine de cargar sus fuentes. */
async function open(page: Page, width = 1280): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${origin}/`);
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
  for (const selector of ['[data-testid="descripcion"]', 'table', 'td', '[data-testid="ficha-fuente"]', '[data-testid="ficha-cifra"]', '[data-testid="eje-etiqueta"]', '[data-testid="marca"]', 'footer']) {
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

test('a 1280 px el cuerpo tiene tres tamaños de letra en escala modular de razón 1,25', async ({ page }) => {
  await open(page);
  const sizes = await page.evaluate(() => {
    const withText = [...document.querySelectorAll('*')].filter((e) => e.tagName !== 'H1' && [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== ''));
    return [...new Set(withText.map((e) => parseFloat(getComputedStyle(e).fontSize)))].sort((a, b) => a - b);
  });
  expect(sizes).toEqual([12.8, 16, 20]);
  for (let i = 1; i < sizes.length; i++) {
    const ratio = Number(sizes[i]) / Number(sizes[i - 1]);
    expect(ratio).toBeGreaterThanOrEqual(1.2);
    expect(ratio).toBeLessThanOrEqual(1.3);
  }
  // La cifra clave es el texto más grande del cuerpo, y el del gráfico el más pequeño.
  expect(await page.getByTestId('dato-clave').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(sizes[2]);
  expect(await page.getByTestId('eje-etiqueta').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(sizes[0]);
});

for (const width of [375, 768, 1280]) {
  test(`${width} px, con las fuentes ya cargadas: nada desborda y el texto del gráfico cabe en su tarjeta`, async ({ page }) => {
    await open(page, width);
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
