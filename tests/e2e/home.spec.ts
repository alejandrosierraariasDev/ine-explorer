import { expect, test } from '@playwright/test';

test('la portada muestra el titular @smoke', async ({ page }) => {
  const response = await page.goto('./');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'IPC frente a salarios' })).toBeVisible();
});

test('la portada está en español y con título', async ({ page }) => {
  await page.goto('./');
  await expect(page).toHaveTitle('IPC frente a salarios');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});

test('el contenido principal está en un landmark main', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('main')).toContainText('IPC frente a salarios');
});
