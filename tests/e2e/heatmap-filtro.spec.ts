import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeIne, longFixtures } from '../fake.js';

// FACT-70: filtro de territorios y de rango de trimestres de la cuadrícula de paro de «Relaciones».
const NOMBRES = ['Andalucía', 'Aragón', 'Asturias, Principado de', 'Balears, Illes', 'Canarias', 'Cantabria', 'Castilla y León', 'Castilla - La Mancha', 'Cataluña', 'Comunitat Valenciana', 'Extremadura', 'Galicia', 'Madrid, Comunidad de', 'Murcia, Región de', 'Navarra, Comunidad Foral de', 'País Vasco', 'Rioja, La', 'Ceuta', 'Melilla'];
const PERIODOS = Array.from({ length: 12 }, (_, i) => `${2024 + Math.floor(i / 4)}T${(i % 4) + 1}`);
const DATA = { territorios: NOMBRES.map((nombre, t) => ({ nombre, datos: PERIODOS.map((periodo, j) => ({ periodo, valor: Math.round((5 + t * 1.3 + j * 0.17) * 100) / 100 })) })) };

let app: Server;
let origin: string;

test.beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeIne(longFixtures) });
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

async function aplicar(page: Page): Promise<void> {
  await page.getByTestId('heatmap-filters').getByRole('button', { name: 'Aplicar filtro' }).click();
}

test('si falta un dato avisa al cargar y el aviso sigue tras filtrar', async ({ page }) => {
  const hueco = { territorios: DATA.territorios.map((t) => (t.nombre.startsWith('Madrid') ? { ...t, datos: t.datos.slice(0, -1) } : t)) };
  await page.route('**/comparar/paro-ccaa.json', (route) => route.fulfill({ json: hueco }));
  await page.goto(`${origin}/relaciones.html`);
  const aviso = page.getByTestId('heatmap-aviso');
  await expect(aviso).toContainText('Madrid (T4 2026)');
  await page.getByTestId('territory-filter').getByRole('checkbox', { name: 'Andalucía', exact: true }).uncheck();
  await aplicar(page);
  await expect(page.getByTestId('heatmap-grid').getByTestId('heatmap-row')).toHaveCount(18);
  await expect(aviso).toBeVisible();
});

for (const width of [375, 768, 1280]) {
  test(`a ${width} px el filtro deja 3 filas × 4 columnas, avisa si no vale (conserva la última válida) y vuelve a 19 × 12`, async ({ page }) => {
    const errores: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    await open(page, width);
    const grid = page.getByTestId('heatmap-grid');
    const terr = page.getByTestId('territory-filter');
    await expect(grid.getByTestId('heatmap-row')).toHaveCount(19);
    await expect(page.getByTestId('chart-figure').getByTestId('heatmap')).toHaveCount(1);
    await expect(terr.getByRole('checkbox')).toHaveCount(19);
    for (const n of NOMBRES.map((x) => x.split(',')[0] as string)) if (!['Madrid', 'Ceuta', 'Melilla'].includes(n)) await terr.getByRole('checkbox', { name: n, exact: true }).uncheck();
    await page.getByTestId('heatmap-filters').getByTestId('filtro-periodo').selectOption({ index: 4 });
    await page.getByTestId('heatmap-filters').getByTestId('filtro-tramo').selectOption({ index: 7 });
    await aplicar(page);
    await expect(grid.getByTestId('heatmap-row')).toHaveCount(3);
    await expect(grid.getByTestId('heatmap-col-label')).toHaveCount(4);
    await expect(grid.getByTestId('heatmap-cell')).toHaveCount(12);
    await expect(page.getByTestId('chart-figure').getByTestId('heatmap')).toHaveCount(1);
    await expect(page.getByTestId('heatmap-table-row')).toHaveCount(3);
    await expect(page.getByTestId('heatmap-table-col')).toHaveCount(4);
    await expect(page.getByTestId('filter-message')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByTestId('heatmap-filters').getByTestId('filtro-periodo').selectOption({ index: 9 });
    await aplicar(page);
    await expect(page.getByTestId('filter-message')).toContainText('no válido');
    await expect(grid.getByTestId('heatmap-row')).toHaveCount(3);
    await page.getByTestId('heatmap-filters').getByTestId('filtro-periodo').selectOption({ index: 0 });
    for (const n of ['Madrid', 'Ceuta', 'Melilla']) await terr.getByRole('checkbox', { name: n, exact: true }).uncheck();
    await expect(page.getByTestId('filter-message')).toContainText('al menos 1 territorio');
    await aplicar(page);
    await expect(grid.getByTestId('heatmap-row')).toHaveCount(1);
    await expect(grid.getByTestId('heatmap-cell')).toHaveCount(8);
    for (const n of NOMBRES.map((x) => x.split(',')[0] as string)) await terr.getByRole('checkbox', { name: n, exact: true }).check();
    await page.getByTestId('heatmap-filters').getByTestId('filtro-tramo').selectOption({ index: 11 });
    await aplicar(page);
    await expect(grid.getByTestId('heatmap-row')).toHaveCount(19);
    await expect(grid.getByTestId('heatmap-col-label')).toHaveCount(12);
    expect(errores).toEqual([]);
  });
}

test('las celdas se animan solo con opacidad, en 400 ms o menos, y sin animación con movimiento reducido', async ({ page }) => {
  await open(page, 1280);
  const dur = (): Promise<string> => page.getByTestId('heatmap-cell').first().evaluate((e) => getComputedStyle(e).animationDuration);
  const nombre = (): Promise<string> => page.getByTestId('heatmap-cell').first().evaluate((e) => getComputedStyle(e).animationName);
  expect(await nombre()).toBe('heat-in');
  expect(parseFloat(await dur())).toBeLessThanOrEqual(0.4);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await nombre()).toBe('none');
});

test('cada cambio válido actualiza a la vez la dirección y la cuadrícula: la dirección abierta en otra ventana muestra lo mismo', async ({ page, browser }) => {
  await open(page, 1280);
  await page.getByTestId('territory-filter').getByRole('checkbox', { name: 'Andalucía', exact: true }).uncheck();
  await page.getByTestId('heatmap-filters').getByTestId('filtro-periodo').selectOption({ index: 11 });
  await expect(page).toHaveURL(/paro_desde=2026T4/);
  const grid = page.getByTestId('heatmap-grid');
  await expect(grid.getByTestId('heatmap-row')).toHaveCount(18);
  await expect(grid.getByTestId('heatmap-col-label')).toHaveCount(1);
  const origen = await grid.innerHTML();
  const otra = await browser.newContext();
  const copia = await otra.newPage();
  await copia.route('**/*ine.es/**', (route) => route.abort());
  await copia.route('**/comparar/paro-ccaa.json', (route) => route.fulfill({ json: DATA }));
  await copia.setViewportSize({ width: 1280, height: 900 });
  await copia.goto(page.url());
  await expect(copia.getByTestId('heatmap-grid').getByTestId('heatmap-row')).toHaveCount(18);
  expect(await copia.getByTestId('heatmap-grid').innerHTML()).toBe(origen);
  await otra.close();
});
