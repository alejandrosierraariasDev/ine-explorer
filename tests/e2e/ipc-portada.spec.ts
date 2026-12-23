import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test, type Page } from '@playwright/test';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { ipcMcp } from '../ipc-mcp.js';

// FACT-55: la portada lleva el gráfico del IPC, que lee solo la consulta «serie» del propio sitio. Arranca la app
// de verdad con el doble del MCP del IPC; la respuesta de «serie» se sustituye en el navegador cuando la prueba
// necesita unos datos concretos (datos de prueba, no cifras del INE).
const SERIE = '**/data/serie/ipc-general/espana.json';
const TRES = { indicador: 'IPC general. Variación anual', territorio: 'España', unidad: '%', fuente: 'prueba', fecha_descarga: '2026-12-01', desde: '2019-04', hasta: '2019-06', datos: [{ periodo: '2019-04', valor: 150.5 }, { periodo: '2019-05', valor: 160.5 }, { periodo: '2019-06', valor: 170.5 }] };

let app: Server;
let origin: string;

test.beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: ipcMcp().fetcher }, undefined, undefined, createDataCache(0));
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  app.close();
});

async function open(page: Page, width = 1280): Promise<string[]> {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`${origin}/`);
  await expect(page.getByTestId('seccion-ipc').locator('svg.rel-svg circle').first()).toBeAttached();
  return requests;
}

test('la portada pide la consulta «serie» al propio sitio y nada al INE ni a otro origen', async ({ page }) => {
  const requests = await open(page);
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
  expect(requests.filter((u) => u.endsWith('/data/serie/ipc-general/espana.json'))).toHaveLength(1);
  expect(requests.filter((u) => u.includes('ipc-variacion-anual'))).toEqual([]);
});

test('con una respuesta de «serie» de tres periodos, el gráfico muestra exactamente esos periodos y valores', async ({ page }) => {
  await page.route(SERIE, (route) => route.fulfill({ json: TRES }));
  await open(page);
  const seccion = page.getByTestId('seccion-ipc');
  await expect(seccion.getByTestId('ipc-periodo')).toHaveText(['2019-04', '2019-05', '2019-06']);
  await expect(seccion.getByTestId('ipc-valor')).toHaveText(['150.5', '160.5', '170.5']);
  expect(await seccion.locator('svg.rel-svg circle').evaluateAll((cs) => cs.map((c) => [c.getAttribute('data-periodo'), c.getAttribute('data-valor')]))).toEqual([
    ['2019-04', '150.5'],
    ['2019-05', '160.5'],
    ['2019-06', '170.5'],
  ]);
  await expect(seccion.getByTestId('ipc-aviso')).toHaveCount(0);
  // FACT-60: el único botón de la sección es «Ver todo» (selección de tramo); sigue sin botón de tabla.
  await expect(seccion.getByRole('button')).toHaveText(['Ver todo']);
  await expect(seccion.getByTestId('tabla-ipc')).toBeVisible();
  expect(await seccion.locator('tbody tr').evaluateAll((rs) => rs.map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent)))).toEqual([
    ['abril 2019', '150,5'],
    ['mayo 2019', '160,5'],
    ['junio 2019', '170,5'],
  ]);
});

test('el aviso de la consulta se ve junto al gráfico, en una región aria-live, con el texto de siempre', async ({ page }) => {
  await page.route(SERIE, (route) =>
    route.fulfill({ json: TRES, headers: { 'x-ipc-estado': JSON.stringify({ ultima_descarga: '2026-11-15', fallo: true, cambios: [{ tipo: 'nuevo', periodo: '2019-06' }] }) } }),
  );
  await open(page);
  const avisos = page.locator('[role="status"][aria-live="polite"]').getByTestId('ipc-aviso');
  await expect(avisos).toHaveText(['Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE', 'Dato nuevo: junio de 2019']);
});

for (const width of [360, 768, 1280]) {
  test(`a ${width} px la sección no provoca scroll horizontal y su texto usa los tamaños de la portada`, async ({ page }) => {
    await open(page, width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const sizes = await page.getByTestId('seccion-ipc').evaluate((s) => {
      const own = (e: Element): boolean => [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');
      const shown = [...s.querySelectorAll('*')].filter((e) => own(e) && !['title', 'desc'].includes(e.tagName) && getComputedStyle(e).display !== 'none');
      return [...new Set(shown.map((e) => `${e.closest('svg') === null ? 'texto' : 'grafico'} ${getComputedStyle(e).fontSize}`))].sort((a, b) => a.localeCompare(b));
    });
    expect(sizes).toEqual(['grafico 12.8px', 'texto 16px']);
  });
}

// FACT-60: tramo «Desde»–«Hasta» dentro del contenedor del gráfico, con teclado, y «Ver todo».
const CATORCE = { ...TRES, desde: '2022-12', hasta: '2024-01', datos: ['2022-12', ...Array.from({ length: 12 }, (_, i) => `2023-${String(i + 1).padStart(2, '0')}`), '2024-01'].map((periodo, i) => ({ periodo, valor: i + 1 })) };
const meses = (page: Page, id: string): Promise<Array<string | null>> => page.getByTestId('seccion-ipc').getByTestId(id).evaluateAll((es) => es.map((e) => e.getAttribute('data-month')));

test('con «Desde» y «Hasta» el gráfico y la tabla muestran solo el tramo; al revés no se aplica; «Ver todo» lo quita', async ({ page }) => {
  await page.route(SERIE, (route) => route.fulfill({ json: CATORCE }));
  await open(page);
  const chart = page.getByTestId('seccion-ipc');
  const frase = await chart.getByTestId('chart-conclusion').textContent();
  await chart.getByLabel('Desde').selectOption('2023-12');
  await chart.getByLabel('Hasta').selectOption('2023-01');
  expect(await meses(page, 'ipc-chart-point')).toHaveLength(14);
  await chart.getByLabel('Desde').selectOption('2023-01');
  await chart.getByLabel('Hasta').selectOption('2023-12');
  const tramo = CATORCE.datos.slice(1, 13).map((d) => d.periodo);
  expect(await meses(page, 'ipc-chart-point')).toEqual(tramo);
  expect(await meses(page, 'chart-table-row')).toEqual(tramo);
  await expect(chart.getByTestId('chart-conclusion')).toHaveText(frase ?? '');
  await chart.getByRole('button', { name: 'Ver todo' }).focus();
  await page.keyboard.press('Enter');
  expect(await meses(page, 'chart-table-row')).toHaveLength(14);
  expect(await meses(page, 'ipc-chart-point')).toHaveLength(14);
});

test('si «serie» no responde, la sección lo dice y no dibuja un gráfico vacío', async ({ page }) => {
  await page.route(SERIE, (route) => route.fulfill({ status: 503, body: 'no' }));
  await page.goto(`${origin}/`);
  await expect(page.getByTestId('seccion-ipc').getByTestId('frase-conclusion')).toHaveText('No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.');
  await expect(page.locator('svg.rel-svg')).toHaveCount(0);
});
