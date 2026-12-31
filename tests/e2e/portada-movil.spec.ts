import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp, longFixtures } from '../fake.js';

// FACT-42 (AC-IPC-7-2): la portada en móvil, con el enlace «Relaciones» añadido. Sobre la app de verdad (src/server.ts
// con la serie larga grabada del INE) y con las fuentes autoalojadas cargadas, como nav.spec.ts:
//  - la cabecera nunca deja «Relaciones» solo en una fila: o va en la fila de la marca con Gráfico, Datos y Fuentes,
//    o bajan los cuatro juntos a una segunda fila;
//  - la tabla «IPC y salarios por año» sigue desplazándose dentro de su caja, pero se leen enteras todas sus cabeceras
//    y cifras sin desplazarla.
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

async function open(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${origin}/`);
  await expect(page.getByTestId('tabla-caja')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

interface Row {
  top: number;
  bottom: number;
  right: number;
}

const headerRows = (page: Page): Promise<{ brand: Row; links: Row[] }> =>
  page.evaluate(() => {
    const row = (e: Element): Row => {
      const r = e.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), right: r.right };
    };
    return { brand: row(document.querySelector('header .brand') as Element), links: [...document.querySelectorAll('header a:not([data-testid="nav-portada"])')].map(row) };
  });

for (const width of [320, 360, 375]) {
  test(`a ${width} px los cuatro enlaces de la cabecera van juntos en una fila bajo la marca`, async ({ page }) => {
    await open(page, width);
    // La marca es el enlace a la portada (FACT-107): sigue en su propia fila.
    await expect(page.getByTestId('nav-portada')).toBeVisible();
    await expect(page.locator('header a:not([data-testid="nav-portada"])')).toHaveText(['Gráfico', 'Datos', 'Fuentes', 'Relaciones']);
    const { brand, links } = await headerRows(page);
    expect(new Set(links.map((l) => l.top)).size).toBe(1);
    expect(Number(links[0]?.top)).toBeGreaterThanOrEqual(brand.bottom);
    for (const link of links) expect(link.right).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

for (const width of [768, 1280]) {
  test(`a ${width} px la marca y los cuatro enlaces van en la misma fila`, async ({ page }) => {
    await open(page, width);
    const { brand, links } = await headerRows(page);
    expect(links).toHaveLength(4);
    expect(new Set([brand, ...links].map((l) => l.top)).size).toBe(1);
  });
}

/** Cuánto sobresale, como mucho, el texto de una cabecera o una cifra de la tabla de la parte visible de su caja. */
const hiddenText = (page: Page): Promise<{ cells: number; hidden: number; scrollable: boolean }> =>
  page.getByTestId('tabla-caja').evaluate((box) => {
    const edge = box.getBoundingClientRect().left + box.clientLeft + box.clientWidth;
    const cells = [...box.querySelectorAll('th, td')];
    const overflow = cells.map((cell) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return range.getBoundingClientRect().right - edge;
    });
    return { cells: cells.length, hidden: Math.max(...overflow), scrollable: box.scrollWidth > box.clientWidth };
  });

for (const width of [320, 360, 375]) {
  test(`a ${width} px la tabla se lee entera sin desplazarla y sigue siendo desplazable en su caja`, async ({ page }) => {
    await open(page, width);
    const state = await hiddenText(page);
    expect(state.cells).toBeGreaterThan(6);
    expect(state.hidden).toBeLessThanOrEqual(0);
    expect(state.scrollable).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
