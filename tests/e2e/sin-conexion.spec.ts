import { expect, test, type BrowserContext, type Page } from '@playwright/test';

// FACT-96: sin red, la portada, «Relaciones» y «Explorador» abren con los datos de la última visita con conexión y
// avisan de la fecha en que se guardaron. La visita con red es rápida a propósito (se cambia de página enseguida):
// el documento de la portada tiene que quedar guardado igualmente.
const VISTAS = ['./', 'relaciones.html', 'explorador.html'];
const AVISO = 'Sin conexión: mostrando datos guardados del ';
const GUARDADO = new Date('2026-12-28T10:00:00');
const HOY = new Date('2026-12-30T10:00:00');

async function visitarConRed(context: BrowserContext): Promise<void> {
  const page = await context.newPage();
  await page.clock.install({ time: GUARDADO });
  for (const ruta of VISTAS) {
    await page.goto(ruta);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await expect(page.locator('h1').first()).toBeVisible();
  }
  await page.close();
}

async function abrirSinRed(context: BrowserContext, ruta: string, ancho = 1280): Promise<Page> {
  const page = await context.newPage();
  await page.setViewportSize({ width: ancho, height: 800 });
  await page.clock.install({ time: HOY });
  const r = await page.goto(ruta);
  expect(r === null || r.ok()).toBe(true);
  await expect(page.locator('h1').first()).toBeVisible();
  return page;
}

/** Ratio de contraste WCAG entre el texto del aviso y su fondo, con los colores calculados por el navegador. */
function contraste(page: Page): Promise<number> {
  return page.getByRole('status').filter({ hasText: AVISO }).evaluate((el) => {
    const rgb = (c: string): number[] => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = (c: number[]): number => {
      const [r = 0, g = 0, b = 0] = c.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const st = getComputedStyle(el);
    const [a, b] = [lum(rgb(st.color)), lum(rgb(st.backgroundColor))].sort((x, y) => y - x);
    return ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
  });
}

test.describe('sin conexión', () => {
  test('las tres vistas abren sin red con el aviso y la fecha de guardado, no la de hoy', async ({ context }) => {
    await visitarConRed(context);
    await context.setOffline(true);
    for (const ruta of VISTAS) {
      const page = await abrirSinRed(context, ruta);
      const aviso = page.getByRole('status').filter({ hasText: AVISO });
      await expect(aviso).toHaveText(`${AVISO}28/12/2026`);
      await expect(aviso).not.toContainText('30/12/2026');
      expect(await contraste(page)).toBeGreaterThanOrEqual(4.5);
      await page.close();
    }
  });

  test('el aviso se lee entero sin desplazamiento horizontal a 360, 768 y 1280 px', async ({ context }) => {
    await visitarConRed(context);
    await context.setOffline(true);
    for (const ancho of [360, 768, 1280]) {
      for (const ruta of VISTAS) {
        const page = await abrirSinRed(context, ruta, ancho);
        const aviso = page.getByRole('status').filter({ hasText: AVISO });
        await expect(aviso).toBeVisible();
        const caja = await aviso.boundingBox();
        expect(caja && caja.x >= 0 && caja.x + caja.width <= ancho).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ancho);
        await page.close();
      }
    }
  });

  test('con red no aparece el aviso en ninguna vista', async ({ page }) => {
    for (const ruta of VISTAS) {
      await page.goto(ruta);
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.getByText(/^Sin conexión: mostrando datos guardados/)).toHaveCount(0);
    }
  });
});
