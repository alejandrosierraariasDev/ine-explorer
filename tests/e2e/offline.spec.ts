import { expect, test } from '@playwright/test';

/**
 * FACT-95 / FACT-97: tras visitar con conexión la portada (y recargarla), «Relaciones» y «Explorador», sin red las
 * tres abren con los últimos datos guardados y la portada avisa; al volver la conexión y recargar, el aviso se va.
 */
const AVISO = '[data-testid=aviso-sin-conexion]';

test('sin red, la portada, Relaciones y Explorador abren con lo guardado; con red, el aviso desaparece', async ({ page, context }) => {
  test.setTimeout(60_000);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect(page.getByTestId('dato-clave').or(page.getByTestId('descripcion')).first()).toBeVisible();
  await page.goto('relaciones.html');
  await expect(page.getByTestId('datos-relaciones')).toBeVisible();
  await page.goto('explorador.html');
  await expect(page.getByTestId('datos-explorador')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => caches.match(new URL('./', location.href).href).then((r) => r !== undefined)), { timeout: 15_000 })
    .toBe(true);

  await context.setOffline(true);
  await page.goto('./');
  await expect(page.locator('h1')).toHaveText('IPC frente a salarios');
  await expect(page.locator(AVISO)).toContainText('Sin conexión: mostrando datos guardados del');
  await page.goto('relaciones.html');
  await expect(page.getByTestId('datos-relaciones')).toBeVisible();
  await page.goto('explorador.html');
  await expect(page.getByTestId('datos-explorador')).toBeVisible();

  await context.setOffline(false);
  await page.goto('./');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('IPC frente a salarios');
  await expect(page.locator(AVISO)).toHaveCount(0);
});
