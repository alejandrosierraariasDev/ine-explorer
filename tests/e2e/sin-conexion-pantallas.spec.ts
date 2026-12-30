import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/**
 * FACT-106 (REQ-I18N-1 y REQ-I18N-4): cada pantalla abierta con red y recargada (la copia guardada la controla) avisa de
 * la falta de conexión al recargarla sin red: en español por defecto y en inglés con «English», sin ningún texto de la
 * pantalla en español. Al volver la red y recargar, el aviso se va. Lo mismo si la pasarela delante de la app ya no la
 * alcanza (502, o 404 de un enrutador): la pantalla sale de la copia guardada, con sus datos y el aviso.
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

// La pasarela sin la app detrás responde 502 (proxy) o 404 (un enrutador que ya no tiene la ruta de la app).
for (const [ruta, status] of [['ipc.html', 502], ['relaciones.html', 502], ['./', 404], ['calor.html', 404], ['explorador.html', 404]] as const) {
  test(`${ruta} con la pasarela sin la app detrás (${status}) sale de la copia guardada con el aviso`, async ({ page, context }) => {
    test.setTimeout(60_000);
    await page.goto(`${ruta}?lang=en`);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 15_000 }).toBe(true);
    await page.waitForLoadState('networkidle');
    const errores = page.getByText(/could not be loaded/);
    const conRed = await errores.count();
    await context.route('**/*', (r) => r.fulfill({ status, body: status === 404 ? '404 page not found' : 'Bad Gateway' }));
    await page.reload();
    const aviso = page.getByTestId('notice-offline');
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText(AVISO.en);
    // Los datos también salen de la copia guardada: ningún error de carga que no hubiera ya con red.
    await expect(errores).toHaveCount(conRed);
  });
}
