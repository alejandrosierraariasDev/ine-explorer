import { expect, test } from '@playwright/test';

/**
 * FACT-106: con «English» elegido, el idioma se conserva al abrir cada pantalla por su dirección (sin ?lang) y, sin red,
 * cada pantalla guardada abre con el aviso de falta de conexión en inglés.
 */
const PANTALLAS = ['calor.html', 'piramide.html', 'ipc.html', 'dispersion.html', 'areas.html', 'relaciones.html', 'explorador.html'];

test('con English elegido, cada pantalla abierta sin red avisa en inglés', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.getByTestId('lang-option-en').click();
  await expect(page.getByTestId('active-language')).toHaveText('en');
  for (const p of PANTALLAS) {
    await page.goto(p);
    await expect(page.getByTestId('active-language')).toHaveText('en');
    await page.waitForLoadState('load');
    await expect
      .poll(() => page.evaluate((u) => caches.match(new URL(u, location.href).href, { ignoreSearch: true }).then((r) => r !== undefined), p), { timeout: 15_000 })
      .toBe(true);
  }
  await context.setOffline(true);
  for (const p of PANTALLAS) {
    await page.goto(p);
    await expect(page.getByTestId('active-language'), p).toHaveText('en');
    await expect(page.getByTestId('notice-offline'), p).toContainText('No connection: showing data saved on');
    await expect(page.getByTestId('notice-offline'), p).not.toContainText('Sin conexión');
  }
  await context.setOffline(false);
});
