import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/**
 * FACT-106 (REQ-I18N-1 y REQ-I18N-4): cada pantalla abierta con red y recargada (la copia guardada la controla) avisa de
 * la falta de conexión al recargarla sin red: en español por defecto y en inglés con «English», sin ningún texto de la
 * pantalla en español. Al volver la red y recargar, el aviso se va. Lo mismo si la pasarela delante de la app ya no la
 * alcanza (502): la pantalla sale de la copia guardada con el aviso.
 */
const PANTALLAS = ['./', 'ipc.html', 'calor.html', 'piramide.html', 'relaciones.html', 'dispersion.html', 'areas.html', 'explorador.html'];
const AVISO = { es: 'Sin conexión: mostrando datos guardados del', en: 'No connection: showing data saved on' } as const;

async function sinRed(page: Page, context: BrowserContext, ruta: string, lang: 'es' | 'en'): Promise<void> {
  await page.goto(`${ruta}?lang=${lang}`);
  // Sin worker (contexto no seguro, p. ej. http://app:8080) la copia guardada es la caché HTTP del navegador.
  const conWorker = await page.evaluate(() => 'serviceWorker' in navigator);
  if (conWorker) await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await page.waitForLoadState('load');
  if (conWorker) await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 15_000 }).toBe(true);
  await context.setOffline(true);
  // La recarga sin red puede no salir de la caché HTTP: entonces se abre la pantalla directamente.
  const recargada = await page.reload().then(() => true, () => false);
  if (!recargada || (await page.locator('main').count()) === 0) await page.goto(`${ruta}?lang=${lang}`);
  const aviso = page.getByTestId('notice-offline');
  await expect(aviso, ruta).toHaveCount(1);
  await expect(aviso, ruta).toBeVisible();
  await expect(aviso, ruta).toContainText(AVISO[lang]);
  if (lang === 'en') await expect(aviso, ruta).not.toContainText(AVISO.es);
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByTestId('notice-offline'), ruta).toHaveCount(0);
}

for (const ruta of PANTALLAS) {
  for (const lang of ['es', 'en'] as const) {
    test(`${ruta} recargada sin red desde la copia guardada avisa de la falta de conexión (${lang})`, async ({ page, context }) => {
      test.setTimeout(60_000);
      await sinRed(page, context, ruta, lang);
    });
  }
}

for (const ruta of ['ipc.html', 'relaciones.html']) {
  test(`${ruta} con la pasarela sin la app detrás (502) sale de la copia guardada con el aviso`, async ({ page, context }) => {
    test.setTimeout(60_000);
    await page.goto(`${ruta}?lang=en`);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 15_000 }).toBe(true);
    await page.waitForLoadState('networkidle');
    await context.route('**/*', (r) => r.fulfill({ status: 502, body: 'Bad Gateway' }));
    await page.reload();
    const aviso = page.getByTestId('notice-offline');
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText(AVISO.en);
  });
}
