import { expect, test, type Page } from '@playwright/test';

// FACT-71: la sección «Relaciones» de la portada: ocupados por sector (EPA, España, miles de personas) en áreas
// apiladas, con leyenda, frase de conclusión, fuente y tabla, sin interacción. Lee solo la consulta «ocupados-sector».
const DATOS = '**/data/ocupados-sector/espana.json';
const SECTORES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];

async function open(page: Page, width = 1280): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  await page.goto('./');
  await expect(page.getByTestId('seccion-relaciones')).toBeVisible();
}

test('muestra 4 áreas, una leyenda con los 4 sectores, la frase, la fuente con enlace y la tabla', async ({ page }) => {
  await open(page);
  const seccion = page.getByTestId('seccion-relaciones');
  await expect(seccion.getByTestId('relaciones-areas-grafico').getByTestId('relaciones-area')).toHaveCount(4);
  await expect(seccion.getByTestId('relaciones-leyenda-entrada')).toHaveText(SECTORES);
  await expect(seccion.getByTestId('relaciones-conclusion')).toContainText(/servicios concentran el \d+,\d %/);
  await expect(seccion.getByTestId('relaciones-fuente')).toContainText('Encuesta de Población Activa');
  await expect(seccion.getByTestId('relaciones-fuente').locator('a')).toHaveAttribute('href', /^https:\/\/www\.ine\.es\//);
  await expect(seccion.getByTestId('relaciones-aviso')).toHaveCount(0);
});

test('la frase coincide con servicios / total del último trimestre de la tabla', async ({ page }) => {
  await open(page);
  const celdas = await page.getByTestId('relaciones-tabla').locator('tbody tr').last().locator('td').allTextContents();
  const [a, i, c, s] = celdas.map((t) => Number(t.replace(',', '.')));
  const peso = (((s as number) / ((a as number) + (i as number) + (c as number) + (s as number))) * 100).toFixed(1).replace('.', ',');
  await expect(page.getByTestId('relaciones-conclusion')).toContainText(`${peso} %`);
});

test('la tabla tiene una fila por trimestre y una columna por sector', async ({ page }) => {
  await open(page);
  const tabla = page.getByTestId('relaciones-tabla');
  await expect(tabla.locator('thead th')).toHaveText(['Trimestre', ...SECTORES]);
  const filas = tabla.locator('tbody tr');
  expect(await filas.count()).toBeGreaterThan(1);
  await expect(filas.first().locator('td')).toHaveCount(4);
});

for (const width of [360, 768, 1280]) {
  test(`a ${width} px el gráfico y la leyenda caben y la página no tiene scroll horizontal`, async ({ page }) => {
    await open(page, width);
    const caja = await page.getByTestId('relaciones-areas-grafico').boundingBox();
    expect((caja?.x ?? 0) + (caja?.width ?? 0)).toBeLessThanOrEqual(width);
    for (const item of await page.getByTestId('relaciones-leyenda-entrada').all()) {
      const b = await item.boundingBox();
      expect((b?.x ?? 0) + (b?.width ?? 0)).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('no hay interacción: ni controles junto al gráfico ni tooltip al pasar el ratón', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('seccion-relaciones').locator('button, select, input')).toHaveCount(0);
  // FACT-62: la sección lleva también la dispersión de renta y paro; lo de ocupados es su bloque propio.
  const seccion = page.getByTestId('relaciones-ocupados');
  const area = seccion.getByTestId('relaciones-area').nth(3);
  const antes = await seccion.getByTestId('relaciones-areas-grafico').innerHTML();
  await area.hover({ force: true });
  await area.click({ force: true });
  expect(await seccion.getByTestId('relaciones-areas-grafico').innerHTML()).toBe(antes);
  await expect(seccion.locator('[role="tooltip"], title')).toHaveCount(0);
});

test('si la consulta falla, la sección muestra el aviso de la capa de datos y ningún gráfico; el resto sigue', async ({ page }) => {
  await page.route(DATOS, (route) => route.fulfill({ status: 503, contentType: 'text/plain', body: 'Datos no disponibles' }));
  await open(page);
  const seccion = page.getByTestId('seccion-relaciones');
  await expect(seccion.getByTestId('relaciones-aviso')).toBeVisible();
  await expect(seccion.getByTestId('relaciones-areas-grafico')).toHaveCount(0);
  await expect(seccion.getByTestId('relaciones-tabla')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByTestId('seccion-ipc')).toBeVisible();
});

test('a 375 px la tabla no parte cabeceras ni cifras: se desplaza dentro de su caja sin desbordar la página', async ({ page }) => {
  await open(page, 375);
  const tabla = page.getByTestId('relaciones-tabla');
  const alto = async (sel: string): Promise<number[]> => tabla.locator(sel).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  const linea = await tabla.locator('tbody th').first().evaluate((e) => parseFloat(getComputedStyle(e).lineHeight) || 24);
  for (const sel of ['thead th', 'tbody td']) for (const h of await alto(sel)) expect(h).toBeLessThan(linea * 2 + 16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
