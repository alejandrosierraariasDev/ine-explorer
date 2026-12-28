import { expect, test } from '@playwright/test';

test('FACT-80: el Explorador se maneja solo con teclado y ofrece los cinco indicadores', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'Explorador' }).click();
  await expect(page.getByTestId('explorador')).toBeVisible();
  const a = page.getByTestId('selector-indicador-a');
  const b = page.getByTestId('selector-indicador-b');
  await expect(a.locator('option')).toHaveText(['IPC', 'tasa de paro', 'renta neta media', 'ocupados por sector', 'población']);
  await expect(b.locator('option')).toHaveCount(5);
  await a.focus();
  await page.keyboard.press('ArrowDown');
  await expect(a).toHaveValue('tasa-paro');
  await b.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(b).toHaveValue('renta-neta-media-persona');
});

test('FACT-80: tasa de paro frente a renta neta media propone una dispersión con un punto por territorio', async ({ page }) => {
  const cruces: string[] = [];
  page.on('response', (r) => r.url().includes('cruce') && !r.url().endsWith('periodos.json') && cruces.push(r.url()));
  await page.goto('explorador.html');
  await page.getByTestId('selector-indicador-a').selectOption({ label: 'tasa de paro' });
  await page.getByTestId('selector-indicador-b').selectOption({ label: 'renta neta media' });
  await expect(page.getByTestId('explorador-propuesta')).toContainText('gráfico de dispersión por territorio');
  await expect(page.getByTestId('explorador-grafico')).toBeVisible();
  expect(await page.getByTestId('explorador-punto').count()).toBeGreaterThanOrEqual(3);
  expect(cruces.length).toBeGreaterThan(0);
});
