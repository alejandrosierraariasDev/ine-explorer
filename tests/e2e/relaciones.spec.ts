import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp, longFixtures } from '../fake.js';

// FACT-42: página «Relaciones» (variación anual del IPC, mes a mes), medida en el navegador sobre la app de verdad
// (src/server.ts con las respuestas grabadas del INE), como nav.spec.ts. La consulta «serie», su única fuente de datos
// (FACT-55), se sustituye en el navegador por una respuesta de prueba: así se ve que el gráfico dibuja solo lo que trae.
const DATA = '**/data/serie/ipc-general/espana.json';
const record = (periodo: string, valor: number): Record<string, unknown> => ({
  indicador: 'IPC general. Variación anual',
  territorio: 'España',
  periodo,
  valor,
  unidad: '%',
  fuente: 'INE – Índice de Precios de Consumo (https://www.ine.es/jaxiT3/Tabla.htm?t=76125)',
  fecha_descarga: '2026-12-19',
});
const THREE = [record('2026-08', 2.7), record('2026-09', -0.4), record('2026-10', 3.1)];
const LONG = Array.from({ length: 100 }, (_, i) => record(`${2018 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, Math.round(Math.sin(i / 7) * 60) / 10));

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

async function open(page: Page, records: unknown[], width = 1280): Promise<string[]> {
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(origin)) foreign.push(r.url());
  });
  await page.route('**/*ine.es/**', (route) => route.abort());
  await page.route(DATA, (route) => route.fulfill({ json: records }));
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${origin}/`);
  await page.getByRole('link', { name: 'Relaciones', exact: true }).click();
  await expect(page).toHaveURL(/relaciones/);
  await expect(page.locator('svg.rel-svg')).toBeVisible();
  return foreign;
}

test('la portada enlaza «Relaciones» y la página dibuja un punto por registro del fichero, sin pedir nada al INE', async ({ page }) => {
  const foreign = await open(page, THREE);
  await expect(page.locator('svg.rel-svg circle')).toHaveCount(3);
  await expect(page.locator('svg.rel-svg polyline')).toHaveCount(1);
  expect(await page.locator('svg.rel-svg circle').evaluateAll((cs) => cs.map((c) => c.getAttribute('data-periodo')))).toEqual(['2026-08', '2026-09', '2026-10']);
  expect(foreign).toEqual([]);
});

test('la frase de encima del gráfico cita el último valor y su mes; debajo, la fuente enlazada al INE', async ({ page }) => {
  await open(page, THREE);
  const frase = page.locator('figure figcaption');
  await expect(frase).toContainText('+3,1 %');
  await expect(frase).toContainText('octubre de 2026');
  const [caption, svg, source] = await Promise.all([frase.boundingBox(), page.locator('svg.rel-svg').boundingBox(), page.getByTestId('fuente-grafico').boundingBox()]);
  expect(caption!.y + caption!.height).toBeLessThanOrEqual(svg!.y);
  expect(svg!.y + svg!.height).toBeLessThanOrEqual(source!.y);
  const link = page.getByTestId('fuente-grafico').getByRole('link', { name: 'INE – Índice de Precios de Consumo' });
  expect(new URL((await link.getAttribute('href'))!).hostname).toMatch(/(^|\.)ine\.es$/);
});

test('«Ver tabla de datos» muestra la tabla con título, cabeceras y una fila por punto, con el mismo mes y valor', async ({ page }) => {
  await open(page, THREE);
  const table = page.getByTestId('tabla-ipc');
  await expect(table).toBeHidden();
  const button = page.getByRole('button', { name: 'Ver tabla de datos' });
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.click();
  await expect(table).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(table.locator('caption')).not.toBeEmpty();
  await expect(table.locator('th')).toHaveText(['Mes', 'Variación anual %']);
  await expect(table.locator('tbody tr')).toHaveText([/agosto de 2026\s*2,7/, /septiembre de 2026\s*-0,4/, /octubre de 2026\s*3,1/]);
  const titles = await page.locator('svg.rel-svg circle title').allTextContents();
  expect(titles).toEqual(['agosto de 2026: +2,7 %', 'septiembre de 2026: -0,4 %', 'octubre de 2026: +3,1 %']);
  await expect(page.locator('svg.rel-svg')).toHaveAttribute('role', 'graphics-document');
  await expect(page.locator('svg.rel-svg')).toHaveAccessibleName(/IPC/);
  const symbols = page.locator('svg.rel-svg [role="graphics-symbol"]');
  await expect(symbols).toHaveCount(3);
  await expect(symbols.last()).toHaveAccessibleName('octubre de 2026: +3,1 %');
  await button.click();
  await expect(table).toBeHidden();
});

for (const width of [360, 768, 1280]) {
  test(`a ${width} px, con la tabla visible, el gráfico y la tabla caben y no hay scroll horizontal`, async ({ page }) => {
    await open(page, LONG, width);
    await expect(page.locator('svg.rel-svg circle')).toHaveCount(100);
    await page.getByRole('button', { name: 'Ver tabla de datos' }).click();
    await expect(page.getByTestId('tabla-ipc').locator('tbody tr')).toHaveCount(100);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    for (const sel of ['svg.rel-svg', '[data-testid="tabla-ipc"]']) {
      const box = (await page.locator(sel).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await page.screenshot({ path: `test-results/relaciones-${width}.png`, fullPage: false });
  });
}

test('si el fichero de datos no llega, la página lo dice y no dibuja un gráfico vacío', async ({ page }) => {
  await page.route(DATA, (route) => route.fulfill({ status: 503, body: 'no' }));
  await page.goto(`${origin}/relaciones.html`);
  await expect(page.locator('figure figcaption')).toContainText('No se han podido cargar');
  await expect(page.locator('svg.rel-svg')).toHaveCount(0);
});
