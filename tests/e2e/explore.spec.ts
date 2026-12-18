import { expect, test, type Page } from '@playwright/test';

const cell = (page: Page, year: string, col: number): Promise<string> =>
  page.locator('[data-testid="tabla-datos"] tbody tr', { has: page.locator('th', { hasText: year }) }).locator('td').nth(col).innerText();

async function expectShown(page: Page, year: string): Promise<void> {
  await expect(page.getByTestId('chart-tooltip-year')).toHaveText(year);
  await expect(page.getByTestId('chart-tooltip-ipc')).toHaveText(await cell(page, year, 0));
  await expect(page.getByTestId('chart-tooltip-salarios')).toHaveText(await cell(page, year, 1));
}

async function yearX(page: Page, year: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`[data-testid="marcador-ipc"][data-anio="${year}"]`).boundingBox();
  if (!box) throw new Error('sin marcador');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('ratón: año y valores iguales a la tabla', async ({ page }) => {
  await page.goto('/');
  const p = await yearX(page, '2022');
  await page.mouse.move(p.x, p.y);
  await expectShown(page, '2022');
  const next = await yearX(page, '2023');
  await page.mouse.move(next.x, next.y);
  await expectShown(page, '2023');
});

test('teclado: tabulador enfoca el gráfico, flechas cambian de año y se anuncian', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  for (let i = 0; i < 6 && !(await page.getByTestId('chart').evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(page.getByTestId('chart')).toBeFocused();
  await page.getByTestId('chart').focus();
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('chart-tooltip-year')).toHaveText(await page.locator('[data-testid="tabla-datos"] tbody th').first().innerText());
  await page.keyboard.press('ArrowRight');
  const second = await page.locator('[data-testid="tabla-datos"] tbody th').nth(1).innerText();
  await expectShown(page, second);
  const live = page.getByTestId('chart-live');
  await expect(live).toContainText(second);
  await expect(live).toContainText(await cell(page, second, 0));
  await expect(live).toContainText(await cell(page, second, 1));
  expect(errors).toEqual([]);
});
