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

test('bajo el gráfico se ve la fuente de cada serie', async ({ page }) => {
  await page.goto('./');
  const sources = page.locator('.source');
  await expect(sources).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    const src = sources.nth(i);
    await expect(src.locator('.source-operation')).not.toBeEmpty();
    await expect(src.locator('.source-table a')).toHaveAttribute('href', /^https:\/\/([a-z0-9-]+\.)*ine\.es\//);
    expect(await src.locator('.source-filters li').count()).toBeGreaterThan(0);
    await expect(src.locator('.source-last')).not.toBeEmpty();
  }
});
