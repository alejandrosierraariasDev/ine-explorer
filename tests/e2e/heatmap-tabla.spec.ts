import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp, longFixtures } from '../fake.js';

// FACT-68: la cuadrícula de paro (data-testid="heatmap-grid") y, junto a ella, la tabla con los mismos valores.
const NOMBRES = ['Andalucía', 'Aragón', 'Asturias, Principado de', 'Balears, Illes', 'Canarias', 'Cantabria', 'Castilla y León', 'Castilla - La Mancha', 'Cataluña', 'Comunitat Valenciana', 'Extremadura', 'Galicia', 'Madrid, Comunidad de', 'Murcia, Región de', 'Navarra, Comunidad Foral de', 'País Vasco', 'Rioja, La', 'Ceuta', 'Melilla'];
const PERIODOS = Array.from({ length: 12 }, (_, i) => `${2024 + Math.floor(i / 4)}T${(i % 4) + 1}`);
const DATA = { territorios: NOMBRES.map((nombre, t) => ({ nombre, datos: PERIODOS.map((periodo, j) => ({ periodo, valor: Math.round((5 + t * 1.3 + j * 0.17) * 100) / 100 })) })) };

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
  await page.route('**/*ine.es/**', (route) => route.abort());
  await page.route('**/comparar/paro-ccaa.json', (route) => route.fulfill({ json: DATA }));
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${origin}/`);
  await page.getByRole('link', { name: 'Relaciones', exact: true }).click();
  await expect(page).toHaveURL(/relaciones/);
}

for (const width of [375, 768, 1280]) {
  test(`a ${width} px la cuadrícula tiene 19 × 12 celdas y la tabla junto a ella repite cada valor`, async ({ page }) => {
    await open(page, width);
    const grid = page.getByTestId('heatmap-grid');
    await expect(grid.getByTestId('heatmap-cell')).toHaveCount(228);
    await expect(grid.getByTestId('heatmap-row-label')).toHaveCount(19);
    await expect(grid.getByTestId('heatmap-col-label')).toHaveCount(12);
    const table = page.getByTestId('unemployment-table');
    await expect(table.locator('thead th[scope=col]')).toHaveCount(13);
    await expect(table.locator('tbody th[scope=row]')).toHaveCount(19);
    const cells = await grid.getByTestId('heatmap-cell').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-value')));
    const tabla = await table.locator('tbody td').evaluateAll((ds) => ds.map((d) => (d.textContent ?? '').replace(' %', '').replace(',', '.')));
    expect(tabla).toEqual(cells);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
