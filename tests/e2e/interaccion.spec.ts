import { expect, test, type Page } from '@playwright/test';

// FACT-85: valor exacto con ratón, dedo y teclado, y reducción de movimiento. Los datos son de prueba (no del INE).
const CRUCE_DIR = '**/data/cruce/renta-neta-media-persona/tasa-paro/';
const IPC_DIR = '**/data/cruce/ipc/ocupados-total/';
const territorios = [
  { codigo: 'm', nombre: 'Madrid', valor_a: 31234.5, valor_b: 7.2 },
  { codigo: 'a', nombre: 'Aragón', valor_a: 25000, valor_b: 9.9 },
  { codigo: 'x', nombre: 'Murcia', valor_a: 18010, valor_b: 14.1 },
];
const periodo = (p: string, n: number): object => ({ periodo: p, territorios: [{ codigo: 'e', nombre: 'España', valor_a: 100 + n * 3.5, valor_b: 20000 + n * 150 }] });

async function rutas(page: Page): Promise<void> {
  await page.route(`${CRUCE_DIR}periodos.json`, (r) => r.fulfill({ json: { periodos: ['2023'] } }));
  await page.route(`${CRUCE_DIR}2023.json`, (r) => r.fulfill({ json: { periodo: '2023', territorios } }));
  await page.route(`${IPC_DIR}periodos.json`, (r) => r.fulfill({ json: { periodos: ['2019', '2020', '2021'] } }));
  for (const [i, p] of ['2019', '2020', '2021'].entries()) await page.route(`${IPC_DIR}${p}.json`, (r) => r.fulfill({ json: periodo(p, i) }));
}

test('FACT-85: el ratón y el teclado muestran territorio, A y B en el cuadro y lo anuncian', async ({ page }) => {
  await rutas(page);
  await page.goto('explorador.html');
  const puntos = page.getByTestId('chart-scatter').getByTestId('chart-point');
  await expect(puntos).toHaveCount(3);
  await puntos.nth(0).hover();
  const tip = page.getByTestId('chart-tooltip');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('Madrid');
  await expect(tip).toContainText('7,2');
  await expect(tip).toContainText('31.234,5');
  await puntos.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(puntos.nth(1)).toBeFocused();
  await expect(page.getByTestId('chart-announcer')).toHaveText(await tip.innerText());
  await expect(tip).toContainText('Aragón');
});

test('FACT-85: las líneas muestran el periodo y reduced-motion quita la animación', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await rutas(page);
  await page.goto('explorador.html');
  await page.getByTestId('view-lines').click();
  const puntos = page.getByTestId('chart-lines').getByTestId('chart-point');
  await expect(puntos).toHaveCount(3);
  await puntos.nth(1).hover();
  await expect(page.getByTestId('chart-tooltip')).toContainText('2020');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('FACT-85: el gráfico de ejemplo comparte la interacción', async ({ page }) => {
  await rutas(page);
  await page.goto('graficos/demo');
  const puntos = page.getByTestId('chart-demo').getByTestId('chart-point');
  await expect(puntos).toHaveCount(3);
  await puntos.nth(2).focus();
  await expect(page.getByTestId('chart-tooltip')).toContainText('Murcia');
});
