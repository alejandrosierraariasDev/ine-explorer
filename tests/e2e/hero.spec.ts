import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp, longFixtures, upToSecondQuarter } from '../fake.js';

// FACT-33: titular, dato clave y gráfico en la primera pantalla; el dato es el texto mayor tras el titular.
// La app efímera de la fase de interfaz es la web estática de dist (solo el titular, sin dato ni gráfico): como en
// typography.spec.ts, este fichero arranca la aplicación de verdad contra el doble del MCP y navega a ella.
//  - «hoy»: la serie larga real (2018–2026) tal como la sirve el INE desde que publicó el coste salarial del tercer
//    trimestre de 2026. La cifra clave es «+0,2 %».
//  - «especificación»: la misma serie sin esa observación, lo que había cuando se escribió la especificación. La
//    cifra clave es «+1,7 %».
// La cifra la deciden los datos del día, así que ninguna medida la usa para encontrar el dato: se localiza por la
// forma de su texto (signo, cifra con un decimal y «%»), igual que lo haría alguien que no conoce el marcado.
const DATASETS = [
  { name: 'hoy', fixtures: longFixtures, figure: '+0,2 %', context: 'Entre 2018 y 2026, los salarios han ganado un 0,2 % de poder adquisitivo frente al IPC.' },
  { name: 'especificación', fixtures: upToSecondQuarter, figure: '+1,7 %', context: 'Entre 2018 y 2026, los salarios han ganado un 1,7 % de poder adquisitivo frente al IPC.' },
] as const;
const FIGURE = /^[+−-]\d+,\d\s%$/;

const apps: Server[] = [];
const origins = new Map<string, string>();

test.beforeAll(async () => {
  for (const { name, fixtures } of DATASETS) {
    const app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(fixtures).fetcher });
    apps.push(app);
    await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
    origins.set(name, `http://127.0.0.1:${(app.address() as AddressInfo).port}/`);
  }
});
test.afterAll(() => {
  for (const app of apps) app.close();
});

async function open(page: Page, width: number, height: number, dataset = 'hoy'): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(String(origins.get(dataset)));
  await expect(page.locator('svg.chart')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** El dato, sin saber su valor ni su marcado: el texto visible con forma de cifra. */
const dato = (page: Page): Locator => page.getByText(FIGURE);
const contexto = (page: Page): Locator => dato(page).locator('xpath=following-sibling::*[1]');

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const box = (locator: Locator): Promise<Box> =>
  locator.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  });

/** Marcado de un párrafo de la tarjeta: etiqueta, marca, hijos, texto propio y texto suelto hasta el siguiente elemento. */
const markup = (locator: Locator) =>
  locator.evaluate((e) => ({
    tag: e.tagName,
    testid: e.getAttribute('data-testid'),
    children: e.childElementCount,
    text: (e.textContent ?? '').replace(/\s+/g, ' ').trim(),
    loose: (e.nextSibling === e.nextElementSibling ? '' : (e.nextSibling?.textContent ?? '')).trim(),
  }));

/** Tipografía y color del dato, y el color de los tokens de ganancia y de pérdida tal como los calcula el navegador. */
const typeOf = (page: Page) =>
  dato(page).evaluate((e) => {
    const cs = getComputedStyle(e);
    const root = getComputedStyle(document.documentElement);
    const tokens = ['--color-gain', '--color-loss'].map((token) => {
      const probe = document.createElement('i');
      probe.style.color = root.getPropertyValue(token).trim();
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    const size = parseFloat(cs.fontSize);
    return { size, family: cs.fontFamily.split(',')[0], numeric: cs.fontVariantNumeric, weight: Number(cs.fontWeight), spacing: parseFloat(cs.letterSpacing) / size, color: cs.color, tokens, fits: e.scrollWidth <= e.clientWidth };
  });

/**
 * Mayor tamaño de letra del resto de textos visibles (todo menos el titular y el dato): el declarado, que es el que
 * da getComputedStyle, y el pintado, que dentro del SVG es el declarado por la escala de su matriz de pantalla.
 */
const otherSizes = (page: Page) =>
  dato(page).evaluate((figure) => {
    const own = (e: Element): string => [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join('').trim();
    const hidden = new Set(['style', 'script', 'title']);
    const shown = (e: Element): boolean => own(e) !== '' && !hidden.has(e.tagName.toLowerCase()) && getComputedStyle(e).display !== 'none';
    const others = [...document.querySelectorAll('body *')].filter((e) => shown(e) && e !== figure && e.closest('h1') === null);
    const declared = (e: Element): number => parseFloat(getComputedStyle(e).fontSize);
    const painted = (e: Element): number => {
      const m = e instanceof SVGGraphicsElement ? e.getScreenCTM() : null;
      return declared(e) * (m === null ? 1 : Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)));
    };
    return { count: others.length, declared: Math.max(...others.map(declared)), painted: Math.max(...others.map(painted)) };
  });

for (const { name, figure, context } of DATASETS) {
  for (const width of [375, 1280]) {
    test(`con los datos de ${name}, a ${width} px el dato es «${figure}» y su contexto es el párrafo siguiente`, async ({ page }) => {
      await open(page, width, 800, name);
      // Una sola cifra visible en la página, en un párrafo sin envoltorios y con la marca de siempre.
      await expect(dato(page)).toHaveCount(1);
      await expect(dato(page)).toBeVisible();
      expect(await markup(dato(page))).toEqual({ tag: 'P', testid: 'dato-clave', children: 0, text: figure, loose: '' });
      await expect(page.getByTestId('dato-clave')).toHaveText(figure);
      await expect(page.getByText(figure, { exact: true })).toHaveCount(1);
      // El nodo siguiente es el contexto: otro párrafo, hermano del dato, con el texto de siempre y nada en medio.
      expect(await markup(contexto(page))).toEqual({ tag: 'P', testid: 'descripcion', children: 0, text: context, loose: '' });
      await expect(page.getByTestId('descripcion')).toHaveText(context);
    });
  }
}

for (const [width, height] of [[1280, 800], [768, 1024], [375, 667]] as const) {
  test(`a ${width}×${height} el dato es el texto mayor tras el titular, en Geist tabular y con color de token`, async ({ page }) => {
    await open(page, width, height);
    await expect(dato(page)).toHaveText(FIGURE);
    const type = await typeOf(page);
    const others = await otherSizes(page);
    // Mayor que cualquier otro texto, por tamaño declarado (el del SVG crece en pantallas estrechas) y por tamaño pintado.
    expect(others.count).toBeGreaterThan(40);
    expect(type.size).toBeGreaterThanOrEqual(56);
    expect(type.size).toBeGreaterThan(others.declared);
    expect(type.size).toBeGreaterThan(others.painted);
    expect(others.painted).toBe(16);
    expect(await contexto(page).evaluate((e) => getComputedStyle(e).fontSize)).toBe('16px');
    expect(type.family).toBe('Geist');
    expect(type.numeric).toContain('tabular-nums');
    expect(type.weight).toBe(400);
    expect(type.spacing).toBeCloseTo(-0.02, 5);
    // El color sale de un token (ganancia o pérdida), nunca de un literal.
    expect(type.tokens).toContain(type.color);
  });

  test(`a ${width}×${height} el contexto queda justo debajo del dato y nada desborda`, async ({ page }) => {
    await open(page, width, height);
    const [figure, context, title] = [await box(dato(page)), await box(contexto(page)), await box(page.locator('h1'))];
    // Justo debajo: de 0 a 24 px entre el borde inferior del dato y el superior del contexto, alineados a la izquierda.
    expect(context.top - figure.bottom).toBeGreaterThanOrEqual(0);
    expect(context.top - figure.bottom).toBeLessThanOrEqual(24);
    expect(context.left).toBe(figure.left);
    // Ni el documento, ni el titular, ni el dato desbordan en horizontal.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const b of [title, figure, context]) {
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.right).toBeLessThanOrEqual(width);
    }
    expect(await page.locator('h1').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    expect((await typeOf(page)).fits).toBe(true);
  });
}

test('a 1280×800 el titular, el dato y el gráfico (tarjeta, figura y dibujo) caben enteros sin scroll', async ({ page }) => {
  await open(page, 1280, 800);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const chart = [await box(page.getByTestId('tarjeta-grafico')), await box(page.locator('figure.chart-card')), await box(page.locator('svg.chart'))];
  const text = [await box(page.locator('h1')), await box(dato(page)), await box(contexto(page))];
  for (const b of [...text, ...chart]) {
    expect(b.top).toBeGreaterThanOrEqual(0);
    expect(b.left).toBeGreaterThanOrEqual(0);
    expect(b.bottom).toBeLessThanOrEqual(800);
    expect(b.right).toBeLessThanOrEqual(1280);
  }
  // Orden de lectura: titular, dato, contexto y gráfico, de arriba abajo.
  const tops = [...text, ...chart].map((b) => b.top);
  expect([...tops].sort((a, b) => a - b)).toEqual(tops);
});

test('el h1 es el único y el primer encabezado, en Fraunces fina con clamp() e interletra cerrada, sin saltos de nivel', async ({ page }) => {
  const sizes: number[] = [];
  for (const width of [375, 1280]) {
    await open(page, width, 800);
    const info = await page.evaluate(() => {
      const h1 = document.querySelector('h1')!;
      const cs = getComputedStyle(h1);
      const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((r): r is CSSStyleRule => r instanceof CSSStyleRule && r.selectorText === 'h1');
      return {
        levels: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => Number(h.tagName[1])),
        text: (h1.textContent ?? '').replace(/\s+/g, ' ').trim(),
        italics: [...h1.querySelectorAll('*')].filter((e) => getComputedStyle(e).fontStyle === 'italic').length,
        family: cs.fontFamily.split(',')[0],
        weight: Number(cs.fontWeight),
        size: parseFloat(cs.fontSize),
        spacing: parseFloat(cs.letterSpacing) / parseFloat(cs.fontSize),
        fontSizeRules: rules.map((r) => r.style.fontSize).filter((v) => v !== ''),
      };
    });
    expect(info.levels[0]).toBe(1);
    expect(info.levels.filter((level) => level === 1)).toHaveLength(1);
    info.levels.forEach((level, i) => expect(level - (info.levels[i - 1] ?? 1)).toBeLessThanOrEqual(1));
    expect(info.text).toBe('IPC frente a salarios');
    expect(info.italics).toBe(0);
    expect(info.family).toBe('Fraunces');
    expect(info.weight).toBeGreaterThanOrEqual(300);
    expect(info.weight).toBeLessThanOrEqual(400);
    expect(info.spacing).toBeGreaterThanOrEqual(-0.04);
    expect(info.spacing).toBeLessThanOrEqual(-0.02);
    expect(info.fontSizeRules).toHaveLength(1);
    expect(info.fontSizeRules[0]).toContain('clamp(');
    sizes.push(info.size);
  }
  expect(sizes[1]).toBeGreaterThanOrEqual(Number(sizes[0]));
});
