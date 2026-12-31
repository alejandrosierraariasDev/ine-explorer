import { expect, test, type Page } from '@playwright/test';

// FACT-55: la portada publicada (la web estática que sirve baseURL) es la de la app, con el diseño de FACT-30 y el
// gráfico del IPC, que lee solo la consulta «serie» del propio sitio. La respuesta de «serie» se sustituye en el
// navegador cuando la prueba necesita unos datos concretos (datos de prueba, no cifras del INE).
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
  await expect(page.getByTestId('seccion-ipc').getByTestId('grafico-ipc')).toBeVisible();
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

test('con la «serie» publicada, el gráfico enseña la variación anual (cifras de un dígito), no el nivel del índice', async ({ page }) => {
  await open(page);
  const valores = await page.getByTestId('seccion-ipc').getByTestId('grafico-ipc-dato-valor').allTextContents();
  expect(valores.length).toBeGreaterThan(12);
  expect(valores.every((v) => /^-?\d+,\d$/.test(v) && Math.abs(Number(v.replace(',', '.'))) < 20)).toBe(true);
  await expect(page.getByTestId('seccion-ipc').getByTestId('frase-conclusion')).toHaveText(/^En [a-z]+ de \d{4}, la variación anual del IPC general de España fue de [+−-]\d,\d %\.$/);
});

test('con una «serie» de tres periodos, gráfico y tabla muestran exactamente esos periodos y valores @smoke', async ({ page }) => {
  await page.route(SERIE, (route) => route.fulfill({ json: TRES }));
  await open(page);
  const seccion = page.getByTestId('seccion-ipc');
  const grafico = seccion.getByTestId('grafico-ipc');
  const datos = grafico.getByTestId('grafico-ipc-dato');
  await expect(datos).toHaveCount(3);
  for (const dato of await datos.all()) await expect(dato).toBeVisible();
  await expect(grafico.getByTestId('grafico-ipc-dato-periodo')).toHaveText(['abril de 2019', 'mayo de 2019', 'junio de 2019']);
  await expect(grafico.getByTestId('grafico-ipc-dato-valor')).toHaveText(['150,5', '160,5', '170,5']);
  await expect(datos.nth(1).getByTestId('grafico-ipc-dato-periodo')).toHaveText('mayo de 2019');
  await expect(grafico.locator('circle')).toHaveCount(3);
  const filas = seccion.getByTestId('tabla-ipc').locator('tbody tr');
  await expect(filas).toHaveCount(3);
  await expect(filas.first()).toBeVisible();
  await expect(filas).toHaveText(['abril de 2019150,5', 'mayo de 2019160,5', 'junio de 2019170,5']);
  await expect(seccion.getByTestId('frase-conclusion')).toHaveText('En junio de 2019, la variación anual del IPC general de España fue de +170,5 %.');
  await expect(seccion.getByTestId('ipc-aviso')).toHaveCount(0);
});

test('los avisos de último dato bueno y de cambios se ven junto al gráfico con el texto de siempre', async ({ page }) => {
  const estado = { ultima_descarga: '2026-11-15', fallo: true, cambios: [{ tipo: 'nuevo', periodo: '2019-06' }] };
  await page.route(SERIE, (route) => route.fulfill({ json: TRES, headers: { 'x-ipc-estado': JSON.stringify(estado) } }));
  await open(page);
  const avisos = page.locator('[role="status"][aria-live="polite"]').getByTestId('ipc-aviso');
  await expect(avisos).toHaveText(['Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE', 'Dato nuevo: junio de 2019']);
});

test('la portada publicada tiene el diseño de FACT-30 (marca, gráfico de IPC frente a salarios, tabla, fichas y pie) y los enlaces', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1, name: 'IPC frente a salarios' })).toBeVisible();
  await expect(page.getByTestId('marca')).toBeVisible();
  const grafico = page.getByTestId('seccion-grafico');
  await expect(grafico.getByTestId('chart-ipc')).toBeVisible();
  await expect(grafico.getByTestId('serie-ipc')).toBeAttached();
  await expect(grafico.getByTestId('serie-salarios')).toBeAttached();
  await expect(page.getByTestId('tabla-datos')).toBeAttached();
  await expect(page.getByTestId('fichas-fuentes')).toContainText('Índice de Precios de Consumo (IPC)');
  await expect(page.getByTestId('ficha-ipc')).toBeVisible();
  await expect(page.getByTestId('ficha-salarios')).toBeVisible();
  await expect(page.getByTestId('pie')).toContainText('Instituto Nacional de Estadística (INE)');
  await expect(page.getByTestId('serie-doc-enlace')).toHaveCount(1);
  await expect(page.getByTestId('enlace-contrato')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Relaciones' })).toHaveCount(1);
  // La sección del IPC es otra, al final del contenido principal.
  await expect(page.locator('main > section').last()).toHaveAttribute('data-testid', 'seccion-ipc');
});

for (const width of [375, 768, 1280]) {
  test(`a ${width} px la portada no tiene scroll horizontal`, async ({ page }) => {
    await page.route(SERIE, (route) => route.fulfill({ json: TRES }));
    await open(page, width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('si «serie» no responde, la sección lo dice y no dibuja un gráfico vacío', async ({ page }) => {
  await page.route(SERIE, (route) => route.fulfill({ status: 503, body: 'no' }));
  await page.goto('./');
  await expect(page.getByTestId('seccion-ipc').getByTestId('frase-conclusion')).toHaveText('No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.');
  await expect(page.getByTestId('grafico-ipc')).toHaveCount(0);
});
