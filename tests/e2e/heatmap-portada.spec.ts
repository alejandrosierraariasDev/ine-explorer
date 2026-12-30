import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp, longFixtures } from '../fake.js';

// FACT-68: en la sección «Relaciones» de la portada, junto a la cuadrícula, la frase de conclusión, la tabla y la fuente;
// y en el eje X de la cuadrícula ninguna etiqueta pisa a otra.
const NOMBRES = ['Andalucía', 'Aragón', 'Asturias, Principado de', 'Balears, Illes', 'Canarias', 'Cantabria', 'Castilla y León', 'Castilla - La Mancha', 'Cataluña', 'Comunitat Valenciana', 'Extremadura', 'Galicia', 'Madrid, Comunidad de', 'Murcia, Región de', 'Navarra, Comunidad Foral de', 'País Vasco', 'Rioja, La', 'Ceuta', 'Melilla'];
const PERIODOS = Array.from({ length: 12 }, (_, i) => `${2024 + Math.floor(i / 4)}T${(i % 4) + 1}`);
const DATA = { territorios: NOMBRES.map((nombre, t) => ({ nombre, datos: PERIODOS.map((periodo, j) => ({ periodo, valor: Math.round((5 + t * 1.3 + j * 0.17) * 100) / 100 })) })) };

interface Caja {
  x: number;
  y: number;
  w: number;
  h: number;
}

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

async function open(page: Page, width: number, path: string): Promise<void> {
  await page.route('**/*ine.es/**', (route) => route.abort());
  await page.route('**/comparar/paro-ccaa.json', (route) => route.fulfill({ json: DATA }));
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${origin}${path}`);
}

function cajas(l: Locator): Promise<Caja[]> {
  return l.evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
}

// Se pisan si se cortan más de 1 px en ambos ejes (la misma tolerancia que la comprobación de solapes de la portada).
function cortan(a: Caja, b: Caja): boolean {
  return a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
}

function solapes(lista: Caja[]): number {
  let n = 0;
  for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) if (cortan(lista[i] as Caja, lista[j] as Caja)) n++;
  return n;
}

for (const width of [375, 768, 1280]) {
  test(`a ${width} px la portada lleva junto a la cuadrícula la conclusión, la tabla y la fuente`, async ({ page }) => {
    await open(page, width, '/');
    const sec = page.locator('#relaciones');
    const grid = sec.getByTestId('heatmap-grid');
    await expect(grid.getByTestId('heatmap-cell')).toHaveCount(228);
    const table = sec.getByTestId('unemployment-table');
    await expect(table.locator('thead th[scope=col]')).toHaveCount(13);
    await expect(table.locator('tbody th[scope=row]')).toHaveCount(19);
    const cells = await grid.getByTestId('heatmap-cell').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-value')));
    const tabla = await table.locator('tbody td').evaluateAll((ds) => ds.map((d) => (d.textContent ?? '').replace(' %', '').replace(',', '.')));
    expect(tabla).toEqual(cells);
    await expect(sec.getByTestId('conclusion-max')).toHaveText('Melilla');
    await expect(sec.getByTestId('conclusion-min')).toHaveText('Andalucía');
    const source = sec.getByTestId('source');
    await expect(source).toContainText('Encuesta de Población Activa (EPA)');
    await expect(source).toContainText('INE');
    expect(await source.locator('a').getAttribute('href')).toMatch(/^https:\/\/www\.ine\.es\//);
    const partes = [sec.getByTestId('conclusion'), table, source];
    for (const p of partes) await expect(p).toBeVisible();
    const boxes = await Promise.all(partes.map(async (p) => (await cajas(p))[0] as Caja));
    expect(solapes(boxes)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

for (const path of ['/', '/relaciones.html']) {
  test(`a 375 px en ${path} las etiquetas de los ejes de la cuadrícula no se pisan`, async ({ page }) => {
    await open(page, 375, path);
    const grid = page.getByTestId('heatmap-grid');
    await expect(grid.getByTestId('heatmap-col-label')).toHaveCount(12);
    await expect(grid.getByTestId('heatmap-col-label').first()).toHaveText('T1 2024');
    const cols = await cajas(grid.getByTestId('heatmap-col-label'));
    const rows = await cajas(grid.getByTestId('heatmap-row-label'));
    expect(rows).toHaveLength(19);
    expect(solapes([...cols, ...rows])).toBe(0);
    for (const c of cols) expect(c.w).toBeGreaterThan(0);
  });
}
