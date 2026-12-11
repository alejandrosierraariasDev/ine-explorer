import { expect, test } from '@playwright/test';

test('la portada muestra el titular @smoke', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'IPC frente a salarios' })).toBeVisible();
});
