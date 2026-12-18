import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp, longFixtures, upToSecondQuarter } from '../fake.js';

// La app efímera de la fase de interfaz es la web estática de dist (solo el titular, sin dato ni gráfico): como en
// typography.spec.ts, este fichero arranca la aplicación de verdad contra el doble del MCP con la serie larga real
// (2018–2026) y navega a ella. Una segunda aplicación lleva los datos de la especificación (sin el coste salarial del
// tercer trimestre de 2026), con los que la cifra clave es «+1,7 %».
const apps: Server[] = [];
let origin: string;
let specOrigin: string;

async function start(fetcher: ReturnType<typeof fakeMcp>['fetcher']): Promise<string> {
  const app = createApp({ url: 'http://mcp.test/mcp', fetcher });
  apps.push(app);
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
}

test.beforeAll(async () => {
  origin = await start(fakeMcp(longFixtures).fetcher);
  specOrigin = await start(fakeMcp(upToSecondQuarter).fetcher);
});
test.afterAll(() => {
  for (const app of apps) app.close();
});

async function open(page: Page, base = origin): Promise<void> {
  await page.goto(base);
  await expect(page.locator('svg.chart')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test('con los datos de la especificación el dato visible es «+1,7 %» y su contexto va justo detrás', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, specOrigin);
  await expect(page.getByTestId('dato-clave')).toHaveText('+1,7 %');
  await expect(page.getByTestId('hero-contexto')).toHaveText('Entre 2018 y 2026, los salarios han ganado un 1,7 % de poder adquisitivo frente al IPC.');
});

// FACT-33: titular, dato clave y gráfico en la primera pantalla; el dato es el texto mayor tras el titular.
test('a 1280×800 titular, dato y gráfico caben sin scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  for (const box of [await page.locator('h1').boundingBox(), await page.getByTestId('hero-dato').boundingBox(), await page.getByTestId('hero-grafico').boundingBox()]) {
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(800);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  }
});

for (const width of [375, 1280]) {
  test(`el contexto va justo debajo del dato y nada desborda a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    const dato = (await page.getByTestId('hero-dato').boundingBox())!;
    const contexto = (await page.getByTestId('hero-contexto').boundingBox())!;
    expect(contexto.y).toBeGreaterThanOrEqual(dato.y + dato.height);
    expect(contexto.y - (dato.y + dato.height)).toBeLessThanOrEqual(24);
    expect(dato.x + dato.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const sizes = await page.evaluate(() => {
      const px = (e: Element): number => parseFloat(getComputedStyle(e).fontSize);
      const others = [...document.querySelectorAll('body *')].filter((e) => e.tagName !== 'H1' && !e.closest('svg') && !e.closest('[data-testid="hero-dato"]') && ![...e.childNodes].every((n) => n.nodeType !== Node.TEXT_NODE || (n.textContent ?? '').trim() === ''));
      return { dato: px(document.querySelector('[data-testid="hero-dato"]')!), max: Math.max(...others.map(px)) };
    });
    expect(sizes.dato).toBeGreaterThan(sizes.max);
  });
}

test('el h1 es el primer encabezado, con Fraunces fina y sin saltos de nivel', async ({ page }) => {
  await open(page);
  const info = await page.evaluate(() => {
    const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')];
    const cs = getComputedStyle(document.querySelector('h1')!);
    return { levels: hs.map((h) => Number(h.tagName[1])), family: cs.fontFamily, weight: Number(cs.fontWeight) };
  });
  expect(info.levels[0]).toBe(1);
  expect(info.levels.filter((l) => l === 1)).toHaveLength(1);
  info.levels.forEach((l, i) => expect(l - (info.levels[i - 1] ?? 1)).toBeLessThanOrEqual(1));
  expect(info.family.split(',')[0]).toContain('Fraunces');
  expect(info.weight).toBeGreaterThanOrEqual(300);
  expect(info.weight).toBeLessThanOrEqual(400);
});

/** Tamaño pintado del dato frente al resto, distancia al contexto, color frente a los tokens y desbordes. */
const heroGeometry = (page: Page) =>
  page.evaluate(() => {
    const span = document.querySelector('[data-testid="dato-clave"]')!;
    const own = (e: Element): string => [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? '').join('').trim();
    const painted = (e: Element): number => {
      const m = e instanceof SVGGraphicsElement ? e.getScreenCTM() : null;
      return parseFloat(getComputedStyle(e).fontSize) * (m === null ? 1 : Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)));
    };
    const visible = (e: Element): boolean => own(e) !== '' && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && !['STYLE', 'SCRIPT', 'TITLE'].includes(e.tagName);
    const others = [...document.querySelectorAll('body *')].filter((e) => visible(e) && e !== span && e.tagName !== 'H1' && e.closest('h1') === null);
    const contexto = document.querySelector('[data-testid="hero-contexto"]')!.getBoundingClientRect();
    const root = getComputedStyle(document.documentElement);
    const tokens = ['--color-gain', '--color-loss'].map((t) => {
      const probe = document.createElement('i');
      probe.style.color = root.getPropertyValue(t).trim();
      document.body.append(probe);
      const value = getComputedStyle(probe).color;
      probe.remove();
      return value;
    });
    const h1 = document.querySelector('h1')!;
    return {
      dato: painted(span),
      max: Math.max(...others.map(painted)),
      gap: contexto.top - span.getBoundingClientRect().bottom,
      color: getComputedStyle(span).color,
      tokens,
      docWidth: document.documentElement.scrollWidth,
      h1Fits: h1.scrollWidth <= h1.clientWidth,
      datoFits: [span, span.parentElement!].every((e) => e.scrollWidth <= e.clientWidth),
    };
  });

// El valor lo decide el INE del día (hoy «+0,2 %» por el coste salarial del 3T-2026; «+1,7 %» sin él, ver
// tests/integration/hero.int.test.ts): aquí se comprueba que el dato está visible sea cual sea la cifra.
for (const width of [375, 1280]) {
  test(`a ${width} px el dato clave es una cifra visible, única, en Geist tabular y con su contexto como siguiente hermano`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    const dato = page.getByTestId('dato-clave');
    await expect(dato).toBeVisible();
    const text = ((await dato.textContent()) ?? '').trim();
    expect(text).toMatch(/^[+−-]\d+,\d %$/);
    const info = await page.evaluate((value) => {
      const span = document.querySelector('[data-testid="dato-clave"]')!;
      const p = span.closest('[data-testid="hero-dato"]')!;
      const cs = getComputedStyle(span);
      const same = [...document.querySelectorAll('body *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() === value));
      return { same: same.length, next: p.nextElementSibling?.getAttribute('data-testid'), family: cs.fontFamily.split(',')[0], numeric: cs.fontVariantNumeric, right: span.getBoundingClientRect().right };
    }, text);
    expect(info.same).toBe(1);
    expect(info.next).toBe('hero-contexto');
    expect(info.family).toContain('Geist');
    expect(info.numeric).toContain('tabular-nums');
    expect(info.right).toBeLessThanOrEqual(width);
    const geo = await heroGeometry(page);
    expect(geo.dato).toBeGreaterThan(geo.max);
    expect(geo.gap).toBeGreaterThanOrEqual(0);
    expect(geo.gap).toBeLessThanOrEqual(24);
    expect(geo.tokens).toContain(geo.color);
    expect(geo.docWidth).toBeLessThanOrEqual(width);
    expect(geo.h1Fits).toBe(true);
    expect(geo.datoFits).toBe(true);
  });
}
