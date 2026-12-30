import { expect, test, type Page } from '@playwright/test';

// FACT-71: la sección «Relaciones» de la portada: ocupados por sector (EPA, España, miles de personas) en áreas
// apiladas, con leyenda, frase de conclusión, fuente y tabla, sin interacción. Lee solo la consulta «ocupados-sector».
const DATOS = '**/data/ocupados-sector/espana.json';
const SECTORES = ['Agricultura', 'Industria', 'Construcción', 'Servicios'];
// Las cifras se escriben a la española (FACT-107): punto de miles y coma decimal («15.234,5»).
const numero = (t: string): number => Number(t.replace(/\./g, '').replace(',', '.'));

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
  await expect(seccion.getByTestId('ocupados-conclusion')).toContainText(/servicios concentran el \d+,\d %/);
  await expect(seccion.getByTestId('ocupados-fuente')).toContainText('Encuesta de Población Activa');
  await expect(seccion.getByTestId('ocupados-fuente').locator('a')).toHaveAttribute('href', /^https:\/\/www\.ine\.es\//);
  await expect(seccion.getByTestId('relaciones-aviso')).toHaveCount(0);
});

test('la frase coincide con servicios / total del último trimestre de la tabla', async ({ page }) => {
  await open(page);
  const celdas = await page.getByTestId('ocupados-tabla').locator('tbody tr').last().locator('td').allTextContents();
  const [a, i, c, s] = celdas.map(numero);
  const peso = (((s as number) / ((a as number) + (i as number) + (c as number) + (s as number))) * 100).toFixed(1).replace('.', ',');
  await expect(page.getByTestId('ocupados-conclusion')).toContainText(`${peso} %`);
});

test('la tabla tiene una fila por trimestre y una columna por sector', async ({ page }) => {
  await open(page);
  const tabla = page.getByTestId('ocupados-tabla');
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

// FACT-74 añade el selector de territorio: 1 select + 2 opciones de unidad + 4 entradas de leyenda.
test('solo los controles de territorio, unidad y leyenda: 1 selector, 2 opciones y 4 entradas', async ({ page }) => {
  await open(page);
  // FACT-70 añade a la misma sección el filtro de la cuadrícula de calor: el resto de controles son solo los suyos.
  const seccion = page.getByTestId('seccion-relaciones');
  const controles = 'button, select, input';
  const ocupados = seccion.getByTestId('relaciones-ocupados');
  await expect(ocupados.locator(controles)).toHaveCount(7);
  await expect(ocupados.locator('select')).toHaveCount(1);
  await expect(ocupados.getByTestId('filtro-territorio')).toHaveValue(/espana|España/i);
  await expect(seccion.getByTestId('filtros-calor').locator(controles)).not.toHaveCount(0);
  const filtro = await seccion.getByTestId('filtros-calor').locator(controles).count();
  // FACT-79 añade a la pirámide sus 3 selectores (territorio, año de inicio y año final).
  const piramide = seccion.getByTestId('piramide-bloque');
  await expect(piramide.locator(controles)).toHaveCount(3);
  await expect(piramide.locator('select')).toHaveCount(3);
  await expect(seccion.locator(controles)).toHaveCount(7 + filtro + 3);
  await expect(page.getByTestId('grafico-ocupados-detalle')).toBeHidden();
});

async function cifras(page: Page, n: number): Promise<string[]> {
  return page.getByTestId('grafico-ocupados-tabla').locator('tbody tr').nth(n).locator('th,td').allTextContents();
}

test('al pasar el ratón sobre un trimestre el detalle trae 4 sectores y el total, como la tabla', async ({ page }) => {
  await open(page);
  const etiqueta = page.getByTestId('grafico-ocupados-eje-trimestre').nth(2);
  const texto = (await etiqueta.textContent()) ?? '';
  await etiqueta.hover();
  const detalle = page.getByTestId('grafico-ocupados-detalle');
  await expect(detalle).toBeVisible();
  await expect(detalle.getByTestId('grafico-ocupados-detalle-fila-sector')).toHaveCount(4);
  await expect(detalle.getByTestId('grafico-ocupados-detalle-fila-total')).toHaveCount(1);
  const nombre = (await detalle.getByTestId('grafico-ocupados-detalle-trimestre').textContent()) ?? '';
  const filas = page.getByTestId('grafico-ocupados-tabla').locator('tbody tr');
  const i = (await filas.allTextContents()).findIndex((t) => t.startsWith(nombre));
  expect(i).toBeGreaterThanOrEqual(0);
  // El eje escribe «2024T3»; el detalle y la tabla, «T3 2024».
  expect(nombre).toBe(texto.replace(/^(\d{4})(T\d)$/, '$2 $1'));
  const [, a, ind, c, s] = await cifras(page, i);
  await expect(detalle.getByTestId('grafico-ocupados-detalle-valor-agricultura')).toHaveText(a as string);
  await expect(detalle.getByTestId('grafico-ocupados-detalle-valor-industria')).toHaveText(ind as string);
  await expect(detalle.getByTestId('grafico-ocupados-detalle-valor-construccion')).toHaveText(c as string);
  await expect(detalle.getByTestId('grafico-ocupados-detalle-valor-servicios')).toHaveText(s as string);
  const suma = [a, ind, c, s].reduce((t, v) => t + numero(v as string), 0);
  const total = numero((await detalle.getByTestId('grafico-ocupados-detalle-valor-total').textContent()) ?? '');
  expect(Math.abs(total - suma)).toBeLessThan(0.001);
  await page.mouse.move(2, 2);
  await expect(detalle).toBeHidden();
});

test('con el teclado: Tab entra, las flechas recorren los trimestres y no se salen del rango', async ({ page }) => {
  await open(page);
  const grafico = page.getByTestId('grafico-ocupados');
  await grafico.locator('svg').focus();
  const detalle = page.getByTestId('grafico-ocupados-detalle');
  const trim = detalle.getByTestId('grafico-ocupados-detalle-trimestre');
  const nombres = (await page.getByTestId('grafico-ocupados-tabla').locator('tbody th').allTextContents()).map((t) => t.trim());
  await expect(trim).toHaveText(nombres[0] as string);
  await page.keyboard.press('ArrowRight');
  await expect(trim).toHaveText(nombres[1] as string);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(trim).toHaveText(nombres[0] as string);
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight');
  await expect(trim).toHaveText(nombres[nombres.length - 1] as string);
});

test('al pasar el ratón por un área o por la leyenda el sector se resalta y los otros 3 se atenúan', async ({ page }) => {
  await open(page);
  const opacidad = async (id: string): Promise<number> => Number(await page.getByTestId(`grafico-ocupados-area-${id}`).evaluate((e) => getComputedStyle(e).opacity));
  const ids = ['agricultura', 'industria', 'construccion', 'servicios'];
  await page.getByTestId('grafico-ocupados-leyenda-industria').hover();
  await expect.poll(() => opacidad('industria')).toBe(1);
  for (const id of ids.filter((x) => x !== 'industria')) {
    const o = await opacidad(id);
    expect(o).toBeGreaterThan(0);
    expect(o).toBeLessThan(1);
  }
  await page.mouse.move(2, 2);
  for (const id of ids) await expect.poll(() => opacidad(id)).toBe(1);
});

test('a 360 px el toque muestra el detalle entero dentro de la ventana, sin scroll horizontal', async ({ browser }) => {
  const contexto = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true });
  const page = await contexto.newPage();
  await page.goto('./');
  await expect(page.getByTestId('seccion-relaciones')).toBeVisible();
  const etiquetas = page.getByTestId('grafico-ocupados-eje-trimestre');
  for (const etiqueta of [etiquetas.first(), etiquetas.last()]) {
    await etiqueta.tap();
    const caja = await page.getByTestId('grafico-ocupados-detalle').boundingBox();
    expect(caja?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((caja?.x ?? 0) + (caja?.width ?? 0)).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  await contexto.close();
});

test('si la consulta falla, la sección muestra el aviso de la capa de datos y ningún gráfico; el resto sigue', async ({ page }) => {
  await page.route(DATOS, (route) => route.fulfill({ status: 503, contentType: 'text/plain', body: 'Datos no disponibles' }));
  await open(page);
  const seccion = page.getByTestId('seccion-relaciones');
  await expect(seccion.getByTestId('relaciones-aviso')).toBeVisible();
  await expect(seccion.getByTestId('relaciones-areas-grafico')).toHaveCount(0);
  await expect(seccion.getByTestId('ocupados-tabla')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByTestId('seccion-ipc')).toBeVisible();
});

test('a 375 px la tabla no parte cabeceras ni cifras: se desplaza dentro de su caja sin desbordar la página', async ({ page }) => {
  await open(page, 375);
  const tabla = page.getByTestId('ocupados-tabla');
  const alto = async (sel: string): Promise<number[]> => tabla.locator(sel).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  const linea = await tabla.locator('tbody th').first().evaluate((e) => parseFloat(getComputedStyle(e).lineHeight) || 24);
  for (const sel of ['thead th', 'tbody td']) for (const h of await alto(sel)) expect(h).toBeLessThan(linea * 2 + 16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
