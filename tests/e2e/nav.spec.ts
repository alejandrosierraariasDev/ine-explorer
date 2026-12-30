import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp, longFixtures } from '../fake.js';

// FACT-32: cabecera con la marca y la navegación por anclas (REQ-NAV-1 a REQ-NAV-5), medida en el navegador sobre
// la portada completa. Como en typography.spec.ts, este fichero arranca la aplicación de verdad (src/server.ts, con
// la serie larga grabada del INE, la que se publica) en un puerto libre y navega a ella: la web estática de la fase
// de interfaz no lleva gráfico ni secciones, y con setContent no hay URL en la que leer el ancla ni origen para las fuentes.
const LINKS = [
  { text: 'Gráfico', hash: '#grafico', section: 'section.chart-section' },
  { text: 'Datos', hash: '#datos', section: '.table-card' },
  { text: 'Fuentes', hash: '#fuentes', section: 'section.sources' },
] as const;
const ACCENT = 'rgb(133, 206, 209)'; // Aqua Splash #85CED1

let app: Server;
let origin: string;

test.beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(longFixtures).fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  app.close();
});

async function open(page: Page, width = 1280): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${origin}/`);
  await expect(page.locator('svg.chart')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const navLinks = (page: Page): Locator => page.locator('header nav a');

/** ¿La caja del elemento corta el área visible de la ventana? */
const inViewport = (locator: Locator): Promise<boolean> =>
  locator.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  });

test('el header lleva la marca y un único nav con «Gráfico», «Datos» y «Fuentes», antes de la sección del gráfico', async ({ page }) => {
  await open(page);
  await expect(page.locator('header')).toHaveCount(1);
  await expect(page.locator('header')).toContainText('ine-explorer');
  await expect(navLinks(page)).toHaveText(LINKS.map((l) => l.text));
  await expect(page.getByRole('navigation')).toHaveCount(1);
  await expect(page.locator('header').getByRole('navigation')).toHaveCount(1);
  await expect(page.locator('header').getByRole('navigation').getByRole('link')).toHaveCount(3);
  const before = await page.evaluate(() => {
    const header = document.querySelector('header')!;
    return (header.compareDocumentPosition(document.querySelector('#grafico')!) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });
  expect(before).toBe(true);
});

test('cada enlace apunta a un ancla que existe una sola vez y es su sección', async ({ page }) => {
  await open(page);
  for (const [i, link] of LINKS.entries()) {
    await expect(navLinks(page).nth(i)).toHaveAttribute('href', link.hash);
    await expect(page.locator(`[id="${link.hash.slice(1)}"]`)).toHaveCount(1);
    expect(await page.locator(link.section).getAttribute('id')).toBe(link.hash.slice(1));
  }
  // Cada sección lleva lo suyo: el gráfico, la tabla con sus filas (hasta 2026) y las fichas de IPC y Salarios.
  await expect(page.locator('#grafico svg.chart')).toHaveCount(1);
  await expect(page.locator('#datos tbody tr').last().locator('th')).toHaveText('2026');
  await expect(page.locator('#fuentes article.source h2')).toHaveText(['IPC', 'Salarios']);
});

test('al pulsar cada enlace la URL termina en su ancla y su sección queda a la vista', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // Datos y Fuentes desde arriba; Gráfico, con la ventana ya desplazada hasta las fuentes.
  for (const link of [LINKS[1], LINKS[2], LINKS[0]]) {
    await page.locator('header nav').getByRole('link', { name: link.text }).click();
    await expect(page).toHaveURL(new RegExp(`${link.hash}$`));
    expect(await inViewport(page.locator(link.section))).toBe(true);
  }
});

test('con el tabulador se llega a los tres enlaces en orden y cada uno muestra el anillo de foco de acento', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  const idle = await navLinks(page).evaluateAll((els) => els.map((e) => getComputedStyle(e).outlineStyle));
  expect(idle).toEqual(['none', 'none', 'none']);
  for (const [i, link] of LINKS.entries()) {
    await page.keyboard.press('Tab');
    const focused = navLinks(page).nth(i);
    await expect(focused).toBeFocused();
    await expect(focused).toHaveText(link.text);
    const ring = await focused.evaluate((e) => ({ style: getComputedStyle(e).outlineStyle, color: getComputedStyle(e).outlineColor, width: getComputedStyle(e).outlineWidth }));
    expect(ring).toEqual({ style: 'solid', color: ACCENT, width: '3px' });
  }
});

for (const width of [320, 375]) {
  test(`a ${width} px la cabecera no desborda y los tres enlaces se ven dentro de la ventana`, async ({ page }) => {
    await open(page, width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(navLinks(page)).toHaveCount(3);
    for (const link of await navLinks(page).all()) {
      await expect(link).toBeVisible();
      const box = (await link.boundingBox())!;
      expect(box.width).toBeGreaterThan(0);
      expect(box.height).toBeGreaterThan(0);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  });
}

test('la marca destaca por peso y color de acento, y marca y enlaces se pintan en Geist sin pedir fuentes a terceros', async ({ page }) => {
  const fonts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'font') fonts.push(new URL(request.url()).origin);
  });
  await open(page);
  const style = (locator: Locator): Promise<{ color: string; weight: number; family: string }> =>
    locator.evaluate((e) => ({ color: getComputedStyle(e).color, weight: Number(getComputedStyle(e).fontWeight), family: String(getComputedStyle(e).fontFamily.split(',')[0]).trim().replace(/["']/g, '') }));
  const brand = await style(page.locator('header .brand'));
  const body = await style(page.getByTestId('descripcion'));
  expect(brand.color).toBe(ACCENT);
  expect(body.weight).toBe(400);
  expect(brand.weight).toBeGreaterThanOrEqual(600);
  expect(brand.family).toBe('Geist');
  for (const link of await navLinks(page).all()) expect((await style(link)).family).toBe('Geist');
  expect(await page.evaluate(() => document.fonts.check('700 16px Geist'))).toBe(true);
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.filter((o) => o !== origin)).toEqual([]);
});

// La medida tiene contenido: ve exactamente la marca, el borde de la cabecera, el color, el subrayado fino y el hover
// de los enlaces (FACT-38), el anillo de foco global y los botones del selector de idioma (FACT-100), cuyos colores
// también son tokens --color-* (su foco es el anillo global).
const HEADER_COLOR_DECLARATIONS = [
  '.site-header { border-bottom: 1px solid var(--color-border) }',
  '.brand { color: var(--color-accent) }',
  'a { color: var(--color-accent) }',
  'a { text-decoration: underline 1px }',
  'a:hover { color: var(--color-text) }',
  ':focus-visible { outline: 3px solid var(--color-accent) }',
  ':focus-visible { outline-offset: 2px }',
  '.lang-selector button { color: var(--color-text) }',
  '.lang-selector button { background: var(--color-surface) }',
  '.lang-selector button { border: 1px solid var(--color-border) }',
  '.lang-selector button { border-radius: 8px }',
  '.lang-selector button[aria-pressed="true"] { background: var(--color-accent) }',
  '.lang-selector button[aria-pressed="true"] { color: var(--color-bg) }',
];

const RING_TOKEN_DECLARATIONS = [
  '.source a:focus-visible, footer a:focus-visible { outline-width: var(--focus-ring-width) }',
  '.source a:focus-visible, footer a:focus-visible { outline-offset: var(--focus-ring-offset) }',
];

/**
 * AC-NAV-5-1, leído del CSSOM: de cada regla que alcanza a la cabecera, a la marca, al nav o a sus enlaces (también
 * con foco: las pseudoclases de estado se quitan del selector antes de comparar) se miran las declaraciones que
 * pueden llevar un color, incluidas las que solo empiezan por el nombre de una abreviada (outline-width,
 * border-bottom…). Ninguna trae un color literal y todo var() que usan es un token --color-*.
 * Por eso el anillo de foco de la hoja de las fichas, que toma el ancho y la separación de tokens que no son de
 * color, se limita a los enlaces de las fichas y del pie: el de los enlaces del nav es el global, `:focus-visible`.
 */
test('las reglas de la cabecera sacan todos sus colores de tokens --color-*, sin literales, y el acento es #85CED1', async ({ page }) => {
  await open(page);
  const found = await page.evaluate(() => {
    const CARRIES_COLOR = /^(color|fill|stroke|box-shadow|[a-z-]+-color|(background|border|outline|text-decoration)(-[a-z-]+)?)$/;
    const plain = (selector: string): string => selector.replace(/:(focus-visible|focus|hover|active|visited|link)/g, '').trim() || '*';
    const reaches = (rule: CSSStyleRule, targets: Element[]): boolean => rule.selectorText.split(',').some((s) => targets.some((t) => t.matches(plain(s))));
    const groupRules = (r: CSSRule): CSSStyleRule[] => (r instanceof CSSGroupingRule ? flat(r.cssRules) : []);
    const flat = (rules: CSSRuleList): CSSStyleRule[] => [...rules].flatMap((r) => (r instanceof CSSStyleRule ? [r] : groupRules(r)));
    const rules = [...document.styleSheets].flatMap((sheet) => flat(sheet.cssRules)).filter((rule) => rule.selectorText !== ':root');
    const declarationsFor = (targets: Element[]): { selector: string; prop: string; value: string }[] =>
      rules
        .filter((rule) => reaches(rule, targets))
        .flatMap((rule) =>
          rule.style.cssText
            .split(';')
            .filter((d) => d.includes(':'))
            .map((d) => ({ selector: rule.selectorText, prop: d.slice(0, d.indexOf(':')).trim(), value: d.slice(d.indexOf(':') + 1).trim() })),
        )
        .filter((d) => CARRIES_COLOR.test(d.prop));
    return {
      header: declarationsFor([...document.querySelectorAll('header, header *')]),
      links: declarationsFor([...document.querySelectorAll('.source a, footer a')]),
      accent: getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim(),
    };
  });
  const text = (d: { selector: string; prop: string; value: string }): string => `${d.selector} { ${d.prop}: ${d.value} }`;
  const all = found.header.map(text);
  expect(all).toEqual(HEADER_COLOR_DECLARATIONS);
  const literal = found.header.filter((d) => /#[0-9a-f]{3,8}\b|\b(rgb|hsl)a?\(/i.test(d.value));
  const foreign = found.header.filter((d) => /var\(\s*--(?!color-)/.test(d.value));
  expect(literal.map(text)).toEqual([]);
  expect(foreign.map(text)).toEqual([]);
  expect(found.accent.toUpperCase()).toBe('#85CED1');
  // Y la misma medida sí ve los tokens del anillo donde se usan: en los enlaces de las fichas y del pie, no en la cabecera.
  const ringTokens = found.links.map(text).filter((d) => d.includes('--focus-ring-'));
  expect(ringTokens).toEqual(RING_TOKEN_DECLARATIONS);
});
