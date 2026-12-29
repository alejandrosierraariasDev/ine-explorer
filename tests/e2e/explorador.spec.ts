import { expect, test, type Locator, type Page } from '@playwright/test';

// FACT-80: el Explorador (explorador.html, enlazado desde el final del main de la portada) compara dos indicadores.
// La web estática se publica sin INE_MCP_URL, así que no lleva los ficheros de «cruce»: las respuestas se sustituyen
// en el navegador por unas de prueba (no son cifras del INE), como en relaciones-dispersion.spec.ts.
const CRUCE_DIR = '**/data/cruce/renta-neta-media-persona/tasa-paro/';
const territorios = (n: number, base: number): { codigo: string; nombre: string; valor_a: number; valor_b: number }[] =>
  Array.from({ length: n }, (_, i) => ({ codigo: `t${i}`, nombre: `Territorio ${i + 1}`, valor_a: base + i * 450, valor_b: Math.round((25 - i) * 10) / 10 }));
const cruce = (periodo: string, n: number): object => ({
  periodo,
  indicador_a: { id: 'renta-neta-media-persona', nombre: 'Renta neta media por persona', unidad: '€' },
  indicador_b: { id: 'tasa-paro', nombre: 'Tasa de paro (media anual)', unidad: '%' },
  fuente: 'prueba',
  fecha_descarga: '2026-12-01',
  total_territorios: n,
  territorios: territorios(n, 11000),
});
// El periodo más reciente en común es 2023 (7 territorios); 2022 trae otro número para que se note si se elige mal.
const CRUCE_2023 = cruce('2023', 7);
const CRUCE_2022 = cruce('2022', 4);

async function tabHasta(page: Page, destino: Locator): Promise<void> {
  for (let i = 0; i < 10 && !(await destino.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(destino).toBeFocused();
}

test('FACT-80: el Explorador se maneja solo con teclado y ofrece «Ninguno» y los seis indicadores', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Explorador' }).click();
  await expect(page.getByTestId('explorador')).toBeVisible();
  const a = page.getByTestId('explorador-selector-a');
  const b = page.getByTestId('explorador-selector-b');
  await expect(page.getByRole('combobox', { name: 'Indicador A' })).toHaveAttribute('data-testid', 'explorador-selector-a');
  await expect(page.getByRole('combobox', { name: 'Indicador B' })).toHaveAttribute('data-testid', 'explorador-selector-b');
  // Por su etiqueta, cada nombre da un único control (el listado propio se llama «Opciones A/B»), y hay un solo
  // encabezado «Explorador».
  await expect(page.getByLabel('Indicador A')).toHaveAttribute('data-testid', 'explorador-selector-a');
  await expect(page.getByLabel('Indicador B')).toHaveAttribute('data-testid', 'explorador-selector-b');
  // La etiqueta de cada selector es otro nombre del mismo control: elegir o leer por ella va a su <select>.
  await expect(page.getByTestId('selector-indicador-a')).toHaveText('Indicador A');
  await expect(page.getByTestId('selector-indicador-a')).toHaveValue('tasa-paro');
  await expect(page.getByTestId('selector-indicador-b')).toHaveValue('renta-neta-media-persona');
  await expect(page.getByRole('heading', { name: 'Explorador' })).toBeVisible();
  await expect(a.locator('option')).toHaveText(['Ninguno', 'IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población']);
  await expect(b.locator('option')).toHaveText(['Ninguno', 'IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población']);
  // De inicio, tasa de paro frente a renta neta media (el par con datos propios de «cruce»).
  await expect(a).toHaveValue('tasa-paro');
  await expect(b).toHaveValue('renta-neta-media-persona');
  const listaA = page.locator('#exp-a-lista');
  await tabHasta(page, a);
  await page.keyboard.press('ArrowDown');
  // El listado se abre en la propia página (se ve en pantalla) con las seis opciones.
  await expect(listaA).toBeVisible();
  await expect(listaA.getByRole('option')).toHaveText(['Ninguno', 'IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población']);
  await expect(a).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Enter');
  await expect(a).toHaveValue('renta-neta-media-persona');
  await expect(listaA).toBeHidden();
  await expect(a).toHaveAttribute('aria-expanded', 'false');
  await tabHasta(page, b);
  await page.keyboard.press('Enter');
  await expect(page.locator('#exp-b-lista')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(b).toHaveValue('poblacion');
  await expect(page.locator('#exp-b-lista')).toBeHidden();
});

test('FACT-80: tasa de paro frente a renta neta media propone una dispersión con un punto por territorio', async ({ page }) => {
  await page.route(`${CRUCE_DIR}periodos.json`, (r) => r.fulfill({ json: { periodos: ['2022', '2023'] } }));
  await page.route(`${CRUCE_DIR}2023.json`, (r) => r.fulfill({ json: CRUCE_2023 }));
  await page.route(`${CRUCE_DIR}2022.json`, (r) => r.fulfill({ json: CRUCE_2022 }));
  const cruces: string[] = [];
  page.on('request', (r) => r.url().includes('/data/cruce/') && !r.url().endsWith('periodos.json') && cruces.push(r.url()));
  await page.goto('explorador.html');
  // De inicio ya propone la dispersión (paro frente a renta); elegirlos de nuevo la mantiene.
  await expect(page.getByTestId('chart-point')).toHaveCount(7);
  await page.getByLabel('Indicador A').selectOption({ label: 'Tasa de paro' });
  await page.getByLabel('Indicador B').selectOption({ label: 'Renta neta media' });
  await expect(page.getByTestId('chart-proposal')).toContainText('gráfico de dispersión por territorio');
  await expect(page.getByTestId('grafico-propuesto')).toBeVisible();
  await expect(page.getByTestId('chart-point')).toHaveCount(7);
  await expect(page.getByTestId('grafico-punto')).toHaveCount(7);
  expect(cruces.length).toBeGreaterThan(0);
  expect(cruces.every((u) => u.endsWith('/2023.json'))).toBe(true);
});

test('FACT-82: IPC y ocupados totales proponen líneas comparadas en el tiempo y volver a paro y renta, la dispersión', async ({ page }) => {
  await page.route(`${CRUCE_DIR}periodos.json`, (r) => r.fulfill({ json: { periodos: ['2023'] } }));
  await page.route(`${CRUCE_DIR}2023.json`, (r) => r.fulfill({ json: CRUCE_2023 }));
  await page.goto('explorador.html');
  await page.getByLabel('Indicador A').selectOption({ label: 'IPC' });
  await page.getByLabel('Indicador B').selectOption({ label: 'Ocupados totales' });
  await expect(page.getByTestId('chart-proposal')).toContainText('líneas comparadas en el tiempo');
  await expect(page.getByTestId('chart-block')).toHaveAttribute('data-chart-type', 'lineas');
  await expect(page.getByTestId('chart-series-line')).toHaveCount(2);
  await expect(page.getByTestId('chart-axis-x')).toHaveCount(1);
  await expect(page.getByTestId('chart-conclusion')).toContainText('Correlación no es causalidad.');
  await page.getByLabel('Indicador A').selectOption({ label: 'Tasa de paro' });
  await page.getByLabel('Indicador B').selectOption({ label: 'Renta neta media' });
  await expect(page.getByTestId('chart-block')).toHaveAttribute('data-chart-type', 'dispersion');
  await expect(page.getByTestId('chart-series-line')).toHaveCount(0);
});

// FACT-83: con menos de 3 puntos en común (territorios en el último periodo y periodos) no hay gráfico ni r, y se avisa;
// la decisión sale de los ficheros de «cruce» del par elegido (aquí, respuestas de prueba), sin recargar la página.
const AVISO = 'No hay suficientes datos en común para comparar estos indicadores';
async function parDePrueba(page: Page, dir: string, periodos: string[], n: number): Promise<string[]> {
  const pedidos: string[] = [];
  await page.route(`**/data/cruce/${dir}/**`, (r) => {
    pedidos.push(r.request().url());
    const fichero = r.request().url().split('/').pop() ?? '';
    return r.fulfill({ json: fichero === 'periodos.json' ? { periodos } : cruce(fichero.slice(0, 4), n) });
  });
  return pedidos;
}

test('FACT-83: con 2 puntos en común avisa tras pedir el cruce del par; con 3, gráfico y r, sin recargar', async ({ page }) => {
  const dos = await parDePrueba(page, 'tasa-paro/ipc', ['2022', '2023'], 2);
  await parDePrueba(page, 'renta-neta-media-persona/ipc', ['2023'], 3);
  await page.goto('explorador.html');
  await page.getByLabel('Indicador A').selectOption({ label: 'IPC' });
  await page.getByLabel('Indicador B').selectOption({ label: 'Tasa de paro' });
  await expect(page.getByText(AVISO, { exact: true })).toBeVisible();
  expect(dos.filter((u) => u.endsWith('/2023.json'))).toHaveLength(1);
  await expect(page.getByTestId('grafico-propuesto')).toHaveCount(0);
  await expect(page.getByTestId('valor-r')).toHaveCount(0);
  await expect(page.getByTestId('frase-relacion')).toHaveCount(0);
  await page.getByLabel('Indicador B').selectOption({ label: 'Renta neta media' });
  await expect(page.getByTestId('grafico-propuesto')).toHaveCount(1);
  await expect(page.getByTestId('grafico-punto')).toHaveCount(3);
  await expect(page.getByTestId('valor-r')).toBeVisible();
  await expect(page.getByText(AVISO)).toHaveCount(0);
});

for (const width of [375, 768, 1280]) {
  test(`FACT-83: el aviso se lee entero sin desbordar a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await parDePrueba(page, 'tasa-paro/ipc', ['2023'], 2);
    await page.goto('explorador.html');
    await page.getByLabel('Indicador A').selectOption({ label: 'IPC' });
    await page.getByLabel('Indicador B').selectOption({ label: 'Tasa de paro' });
    const aviso = page.getByText(AVISO, { exact: true });
    await expect(aviso).toBeVisible();
    const caja = await aviso.boundingBox();
    expect((caja?.x ?? -1) >= 0 && (caja?.x ?? 0) + (caja?.width ?? Infinity) <= width).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

// FACT-92: los indicadores elegidos quedan en la dirección (`?indicadores=`, en la query como la vista IPC); «Ninguno»
// quita un indicador, y la dirección sin ninguno es `?indicadores=` (distinta de la base, que abre con los de inicio).
test('FACT-92: la dirección guarda los indicadores elegidos y se restaura al recargar y en una ventana nueva', async ({ page, browser, baseURL }) => {
  await page.goto('explorador.html');
  const a = page.getByTestId('explorador-selector-a');
  const b = page.getByTestId('explorador-selector-b');
  await b.selectOption({ label: 'Ninguno' });
  await a.selectOption({ label: 'Ninguno' });
  await expect(page).toHaveURL(/\?indicadores=$/);
  await a.selectOption({ label: 'IPC' });
  await expect(page).toHaveURL(/\?indicadores=ipc$/);
  await b.selectOption({ label: 'Población' });
  await expect(page).toHaveURL(/\?indicadores=ipc%2Cpoblacion$/);
  await page.reload();
  await expect(a).toHaveValue('ipc');
  await expect(b).toHaveValue('poblacion');
  const otro = await browser.newContext({ baseURL });
  const nueva = await otro.newPage();
  await nueva.goto(page.url());
  await expect(nueva.getByTestId('explorador-selector-a')).toHaveValue('ipc');
  await expect(nueva.getByTestId('explorador-selector-b')).toHaveValue('poblacion');
  await nueva.goto('explorador.html?indicadores=');
  await expect(nueva.getByTestId('explorador-selector-a')).toHaveValue('');
  await expect(nueva.getByTestId('explorador-selector-b')).toHaveValue('');
  await otro.close();
});
