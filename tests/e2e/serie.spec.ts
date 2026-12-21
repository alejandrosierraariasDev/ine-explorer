import { expect, test } from '@playwright/test';

// La web publicada (la que sirve baseURL) enlaza el documento de «serie» desde su portada.
test('desde la web publicada se abre el documento de «serie» con sus parámetros y campos', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('serie-doc-enlace').click();
  await expect(page).toHaveURL(/serie/);
  await expect(page.getByTestId('serie-doc-parametros')).toBeVisible();
  expect(await page.getByTestId('serie-doc-campo').count()).toBeGreaterThan(0);
});
