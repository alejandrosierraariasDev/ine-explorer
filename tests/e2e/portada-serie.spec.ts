import { expect, test, type Page } from '@playwright/test';

// FACT-55: la portada publicada (la web estática que sirve baseURL) lleva el gráfico del IPC, que lee solo la
// consulta «serie» del propio sitio. La respuesta de «serie» se sustituye en el navegador cuando la prueba necesita
// unos datos concretos (datos de prueba, no cifras del INE).
const SERIE = '**/data/serie/ipc-general/espana.json';
const TRES = {
  indicador: 'IPC general. Variación anual',
  territorio: 'España',
  unidad: '%',
  fuente: 'prueba',
  fecha_descarga: '2026-12-01',
  desde: '2019-04',
  hasta: '2019-06',
  datos: [
    { periodo: '2019-04', valor: 150.5 },
    { periodo: '2019-05', valor: 160.5 },
    { periodo: '2019-06', valor: 170.5 },
  ],
};

async function open(page: Page, width = 1280): Promise<string[]> {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.setViewportSize({ width, height: 800 });
  await page.goto('./');
  await expect(page.getByTestId('seccion-grafico').getByTestId('grafico-ipc')).toBeVisible();
  return requests;
}

test('la portada publicada pide la consulta «serie» al propio sitio y nada al INE ni a otro origen @smoke', async ({ page, baseURL }) => {
  const requests = await open(page);
  const origin = new URL(String(baseURL)).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
  expect(requests.filter((u) => u.includes('ine.es'))).toEqual([]);
  expect(requests.filter((u) => u.endsWith('/data/serie/ipc-general/espana.json'))).toHaveLength(1);
  expect(requests.filter((u) => u.includes('ipc-variacion-anual'))).toEqual([]);
});

test('con una «serie» de tres periodos, gráfico y tabla muestran exactamente esos periodos y valores @smoke', async ({ page }) => {
  await page.route(SERIE, (route) => route.fulfill({ json: TRES }));
  await open(page);
  const seccion = page.getByTestId('seccion-grafico');
  const grafico = seccion.getByTestId('grafico-ipc');
  await expect(grafico.getByTestId('grafico-ipc-dato-periodo')).toHaveText(['2019-04', '2019-05', '2019-06']);
  await expect(grafico.getByTestId('grafico-ipc-dato-valor')).toHaveText(['150.5', '160.5', '170.5']);
  await expect(grafico.locator('circle')).toHaveCount(3);
  const filas = seccion.getByTestId('tabla-ipc').locator('tbody tr');
  await expect(filas).toHaveCount(3);
  await expect(filas.first()).toBeVisible();
  await expect(filas).toHaveText(['abril 2019150,5', 'mayo 2019160,5', 'junio 2019170,5']);
  await expect(seccion.getByTestId('frase-conclusion')).toHaveText('En junio 2019, la variación anual del IPC general de España fue de +170,5 %.');
  await expect(seccion.getByTestId('ipc-aviso')).toHaveCount(0);
});

test('los avisos de último dato bueno y de cambios se ven junto al gráfico con el texto de siempre', async ({ page }) => {
  const estado = { ultima_descarga: '2026-11-15', fallo: true, cambios: [{ tipo: 'nuevo', periodo: '2019-06' }] };
  await page.route(SERIE, (route) => route.fulfill({ json: TRES, headers: { 'x-ipc-estado': JSON.stringify(estado) } }));
  await open(page);
  const avisos = page.locator('[role="status"][aria-live="polite"]').getByTestId('ipc-aviso');
  await expect(avisos).toHaveText(['Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE', 'Dato nuevo: junio de 2019']);
});

test('la portada publicada conserva titular y enlaces, y añade fichas de fuentes y pie', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1, name: 'IPC frente a salarios' })).toBeVisible();
  await expect(page.getByTestId('serie-doc-enlace')).toHaveCount(1);
  await expect(page.getByTestId('fichas-fuentes')).toContainText('Índice de Precios de Consumo (IPC)');
  await expect(page.getByTestId('pie')).toContainText('Instituto Nacional de Estadística (INE)');
});

for (const width of [375, 768, 1280]) {
  test(`a ${width} px la portada no tiene scroll horizontal y el gráfico ocupa el hueco que tenía reservado`, async ({ page }) => {
    await page.route(SERIE, (route) => route.fulfill({ json: TRES }));
    await open(page, width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const [hueco, svg] = await page.locator('#rel-grafico').evaluate((c) => [c.getBoundingClientRect().height, (c.firstElementChild as Element).getBoundingClientRect().height]);
    expect(Math.abs(Number(hueco) - Number(svg))).toBeLessThanOrEqual(1);
  });
}

test('si «serie» no responde, la sección lo dice y no dibuja un gráfico vacío', async ({ page }) => {
  await page.route(SERIE, (route) => route.fulfill({ status: 503, body: 'no' }));
  await page.goto('./');
  await expect(page.getByTestId('seccion-grafico').getByTestId('frase-conclusion')).toHaveText('No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.');
  await expect(page.getByTestId('grafico-ipc')).toHaveCount(0);
});
