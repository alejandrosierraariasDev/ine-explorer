import { expect, test, type Page } from '@playwright/test';

// FACT-62: el gráfico de dispersión de «Relaciones» (la web que sirve baseURL) dibuja un punto por territorio en
// (renta, paro) con la respuesta de «cruce» de su fichero propio. La respuesta se sustituye en el navegador por una de
// prueba (no son cifras del INE): 19 territorios del año 2022.
const RENTA_PARO = '**/data/cruce/renta-neta-media-persona/tasa-paro.json';
const NOMBRES = ['Andalucía', 'Aragón', 'Asturias, Principado de', 'Balears, Illes', 'Canarias', 'Cantabria', 'Castilla y León', 'Castilla - La Mancha', 'Cataluña', 'Comunitat Valenciana', 'Extremadura', 'Galicia', 'Madrid, Comunidad de', 'Murcia, Región de', 'Navarra, Comunidad Foral de', 'País Vasco', 'Rioja, La', 'Ceuta', 'Melilla'];
const TERRITORIOS = NOMBRES.map((nombre, i) => ({ codigo: `t${i}`, nombre, valor_a: 11000 + i * 450, valor_b: Math.round((25 - i) * 10) / 10 }));
const CRUCE = {
  periodo: '2022',
  indicador_a: { id: 'renta-neta-media-persona', nombre: 'Renta neta media por persona', unidad: '€' },
  indicador_b: { id: 'tasa-paro', nombre: 'Tasa de paro (media anual)', unidad: '%' },
  fuente: 'prueba',
  fecha_descarga: '2026-12-01',
  total_territorios: 19,
  territorios: TERRITORIOS,
};

async function open(page: Page, width = 1280): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.route(RENTA_PARO, (route) => route.fulfill({ json: CRUCE }));
  await page.goto('relaciones.html');
  await expect(page.locator('[data-testid^="scatter-point-"]')).toHaveCount(19);
}

test('«Relaciones» dibuja un punto por territorio con la renta y el paro de la respuesta de «cruce»', async ({ page }) => {
  await open(page);
  const grafico = page.getByTestId('relaciones-grafico');
  const puntos = grafico.locator('[data-testid^="scatter-point-"]');
  await expect(puntos).toHaveCount(19);
  const leidos = await puntos.evaluateAll((cs) => cs.map((c) => [c.getAttribute('aria-label'), Number(c.getAttribute('data-renta')), Number(c.getAttribute('data-paro'))]));
  expect(leidos).toEqual(TERRITORIOS.map((t) => [t.nombre, t.valor_a, t.valor_b]));
  await expect(grafico.getByTestId('relaciones-eje-x')).toHaveText('Renta neta media por persona (€)');
  await expect(grafico.getByTestId('relaciones-eje-y')).toHaveText('Tasa de paro (%)');
  await expect(page.locator('#rel-dispersion-aviso')).toHaveText('19 territorios, año 2022');
});

test('las cajas de los puntos están donde se dibujan: más renta, más a la derecha; más paro, más arriba', async ({ page }) => {
  await open(page);
  const cajas = await page.locator('[data-testid^="scatter-point-"]').evaluateAll((cs) => cs.map((c) => c.getBoundingClientRect()).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width })));
  for (const c of cajas) expect(c.w).toBeGreaterThan(0);
  for (let i = 1; i < cajas.length; i++) {
    expect((cajas[i] as { x: number }).x).toBeGreaterThan((cajas[i - 1] as { x: number }).x);
    expect((cajas[i] as { y: number }).y).toBeGreaterThan((cajas[i - 1] as { y: number }).y);
  }
});

test('con la última descarga fallida, la nota dice de cuándo son los datos guardados', async ({ page }) => {
  await page.route(RENTA_PARO, (route) => route.fulfill({ json: CRUCE, headers: { 'x-cruce-estado': JSON.stringify({ ultima_descarga: '2026-11-15', fallo: true }) } }));
  await page.goto('relaciones.html');
  await expect(page.locator('#rel-dispersion-aviso')).toHaveText('19 territorios, año 2022. Se muestran los últimos datos guardados: datos del 15/11/2026.');
});

test('a 360 px el gráfico de dispersión cabe en la ventana', async ({ page }) => {
  await open(page, 360);
  const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(ancho).toBeLessThanOrEqual(360);
});

// La sección «Relaciones» de la portada lleva la misma dispersión, junto a los ocupados por sector (FACT-71).
async function openPortada(page: Page, width = 1280): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.route(RENTA_PARO, (route) => route.fulfill({ json: CRUCE }));
  await page.goto('./');
  await expect(page.getByTestId('seccion-relaciones').locator('[data-testid^="scatter-point-"]')).toHaveCount(19);
}

test('la sección «Relaciones» de la portada dibuja los 19 puntos de «cruce» con sus ejes rotulados', async ({ page }) => {
  await openPortada(page);
  const grafico = page.getByTestId('seccion-relaciones').getByTestId('relaciones-grafico');
  await expect(page.getByTestId('relaciones-grafico')).toHaveCount(1);
  const leidos = await grafico.locator('[data-testid^="scatter-point-"]').evaluateAll((cs) => cs.map((c) => [c.getAttribute('aria-label'), Number(c.getAttribute('data-renta')), Number(c.getAttribute('data-paro'))]));
  expect(leidos).toEqual(TERRITORIOS.map((t) => [t.nombre, t.valor_a, t.valor_b]));
  await expect(grafico.getByTestId('relaciones-eje-x')).toHaveText('Renta neta media por persona (€)');
  await expect(grafico.getByTestId('relaciones-eje-y')).toHaveText('Tasa de paro (%)');
  await expect(grafico.locator('svg')).toHaveAttribute('data-periodo', '2022');
  await expect(page.locator('#rel-dispersion-aviso')).toHaveText('19 territorios, año 2022');
  for (const c of await grafico.locator('[data-testid^="scatter-point-"]').all()) await expect(c).toBeVisible();
});

test('en la portada, si fallan los ocupados por sector, la dispersión de renta y paro sigue', async ({ page }) => {
  await page.route('**/data/ocupados-sector/espana.json', (route) => route.fulfill({ status: 503, contentType: 'text/plain', body: 'Datos no disponibles' }));
  await openPortada(page);
  await expect(page.getByTestId('relaciones-aviso')).toBeVisible();
});

for (const width of [360, 768]) {
  test(`a ${width} px la dispersión de la portada cabe en la ventana`, async ({ page }) => {
    await openPortada(page, width);
    const caja = await page.getByTestId('relaciones-grafico').boundingBox();
    expect((caja?.x ?? 0) + (caja?.width ?? 0)).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

// FACT-64: con cifras reales hay pares casi iguales (Balears/Aragón, Madrid/Navarra). Cada punto se recorta a su celda,
// así que su centro siempre le pertenece al puntero y al dedo, aunque el vecino esté activo y más grande.
const CERCANOS: Array<[number, number]> = [
  [11041, 19], [14216, 9.6], [13649, 11.5], [14186, 9.9], [11101, 17.5], [13342, 9.5], [13270, 10.5], [11468, 13.9], [14911, 9.9], [12205, 14.1],
  [10497, 17.6], [12965, 11.6], [15584, 10.8], [10960, 13.4], [15586, 10.2], [16568, 8.9], [13953, 10.1], [12009, 23.2], [12410, 24.6],
];
const CRUCE_CERCANOS = { ...CRUCE, territorios: NOMBRES.map((nombre, i) => ({ codigo: `t${i}`, nombre, valor_a: (CERCANOS[i] as [number, number])[0], valor_b: (CERCANOS[i] as [number, number])[1] })) };

async function openCercanos(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.route(RENTA_PARO, (route) => route.fulfill({ json: CRUCE_CERCANOS }));
  await page.goto('relaciones.html');
  await expect(page.locator('[data-testid^="scatter-point-"]')).toHaveCount(19);
}

const activos = (page: Page): Promise<string[]> => page.locator('.punto-activo').evaluateAll((cs) => cs.map((c) => String(c.getAttribute('data-testid'))));

for (const width of [360, 768, 1280]) {
  test(`a ${width} px cada uno de los 19 puntos se activa con el ratón aunque tenga un vecino casi encima`, async ({ page }) => {
    await openCercanos(page, width);
    for (const p of await page.locator('[data-testid^="scatter-point-"]').all()) {
      await p.hover();
      await expect(page.getByTestId('chart-tooltip')).toContainText(String(await p.getAttribute('data-territorio')));
      expect(await activos(page)).toEqual([await p.getAttribute('data-testid')]);
    }
  });
}

test('a 360 px el ratón pasa de Galicia a Ceuta y de Navarra a Madrid sin quedarse en el vecino', async ({ page }) => {
  await openCercanos(page, 360);
  for (const [a, b] of [['galicia', 'ceuta'], ['navarra', 'madrid']]) {
    await page.getByTestId(`scatter-point-${a}`).hover();
    await page.getByTestId(`scatter-point-${b}`).hover();
    expect(await activos(page)).toEqual([`scatter-point-${b}`]);
  }
  await expect(page.getByTestId('chart-tooltip')).toContainText('Madrid, Comunidad de');
});

test.describe('con el dedo', () => {
  test.use({ hasTouch: true });
  test('a 360 px se toca Canarias y luego Aragón, al lado de Balears: solo queda Aragón', async ({ page }) => {
    await openCercanos(page, 360);
    await page.getByTestId('scatter-point-canarias').tap();
    expect(await activos(page)).toEqual(['scatter-point-canarias']);
    await page.getByTestId('scatter-point-aragon').tap();
    expect(await activos(page)).toEqual(['scatter-point-aragon']);
    await expect(page.getByTestId('chart-tooltip')).toContainText('Aragón');
    await page.getByTestId('scatter-point-baleares').tap();
    expect(await activos(page)).toEqual(['scatter-point-baleares']);
  });
});
