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

test('FACT-80: el Explorador se maneja solo con teclado y ofrece los seis indicadores', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Explorador' }).click();
  await expect(page.getByTestId('explorador')).toBeVisible();
  const a = page.getByTestId('explorer-indicator-a');
  const b = page.getByTestId('explorer-indicator-b');
  await expect(page.getByRole('combobox', { name: 'Indicador A' })).toHaveAttribute('data-testid', 'explorer-indicator-a');
  await expect(page.getByRole('combobox', { name: 'Indicador B' })).toHaveAttribute('data-testid', 'explorer-indicator-b');
  // Por su etiqueta, cada nombre da un único control (el listado propio se llama «Opciones A/B»), y hay un solo
  // encabezado «Explorador».
  await expect(page.getByLabel('Indicador A')).toHaveAttribute('data-testid', 'explorer-indicator-a');
  await expect(page.getByLabel('Indicador B')).toHaveAttribute('data-testid', 'explorer-indicator-b');
  await expect(page.getByRole('heading', { name: 'Explorador' })).toBeVisible();
  await expect(a.locator('option')).toHaveText(['IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población']);
  await expect(b.locator('option')).toHaveText(['IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población']);
  // De inicio, tasa de paro frente a renta neta media (el par con datos propios de «cruce»).
  await expect(a).toHaveValue('tasa-paro');
  await expect(b).toHaveValue('renta-neta-media-persona');
  const listaA = page.locator('#exp-a-lista');
  await tabHasta(page, a);
  await page.keyboard.press('ArrowDown');
  // El listado se abre en la propia página (se ve en pantalla) con las seis opciones.
  await expect(listaA).toBeVisible();
  await expect(listaA.getByRole('option')).toHaveText(['IPC', 'Tasa de paro', 'Renta neta media', 'Ocupados totales', 'Ocupados por sector', 'Población']);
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
  await expect(page.getByTestId('explorador-grafico')).toBeVisible();
  await expect(page.getByTestId('chart-point')).toHaveCount(7);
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
