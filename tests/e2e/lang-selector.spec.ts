import { expect, test, type Locator, type Page } from '@playwright/test';

// FACT-100: el selector de idioma está en la cabecera común de la portada, de «Relaciones» y del Explorador, visible y
// sin pisar la marca ni los enlaces, a 375, 768 y 1280 px. Lo añade lang.js, que carga el script propio de cada página
// (o el documento, en las páginas de cada vista). Una captura por página y ancho queda como evidencia.
const PAGINAS = ['./', 'relaciones.html', 'explorador.html', 'ipc.html', 'dispersion.html', 'calor.html', 'areas.html', 'piramide.html'];
const ANCHOS = [375, 768, 1280];

type Caja = { x: number; y: number; width: number; height: number };

const seSolapan = (a: Caja, b: Caja): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function cajas(l: Locator): Promise<Caja[]> {
  const out: Caja[] = [];
  for (const e of await l.all()) {
    const c = await e.boundingBox();
    if (c) out.push(c);
  }
  return out;
}

async function comprobarSelector(page: Page, width: number): Promise<void> {
  const header = page.getByTestId('site-header');
  const selector = header.getByTestId('lang-selector');
  await expect(selector).toHaveCount(1);
  await expect(selector).toBeVisible();
  await expect(selector.locator('button')).toHaveText(['Español', 'English']);
  const caja = (await selector.boundingBox()) as Caja;
  expect(caja.x).toBeGreaterThanOrEqual(0);
  expect(caja.x + caja.width).toBeLessThanOrEqual(width);
  for (const otra of await cajas(header.locator('.brand, nav a'))) expect(seSolapan(caja, otra)).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const width of ANCHOS) {
  for (const ruta of PAGINAS) {
    test(`a ${width} px ${ruta} lleva el selector de idioma en su cabecera, dentro de la ventana y sin solapes`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(ruta);
      await comprobarSelector(page, width);
      const nombre = ruta === './' ? 'portada' : ruta.replace('.html', '');
      await page.getByTestId('site-header').screenshot({ path: test.info().outputPath(`selector-${width}-${nombre}.png`) });
      await page.screenshot({ path: test.info().outputPath(`pagina-${width}-${nombre}.png`) });
    });
  }
}

for (const ruta of ['relaciones.html', 'explorador.html']) {
  test(`en ${ruta} el selector cambia el idioma con el teclado y el contenido principal queda marcado`, async ({ page }) => {
    await page.goto(ruta);
    await expect(page.getByTestId('page-content')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await page.getByTestId('lang-option-en').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('lang-option-en')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('lang-option-es').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  });
}

test('la vista propia de la dispersión lleva un solo selector, aunque la cargan su documento y su script', async ({ page }) => {
  await page.goto('dispersion.html');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.getByTestId('lang-selector')).toHaveCount(1);
  await page.getByTestId('lang-option-en').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('lang-option-en')).toHaveAttribute('aria-pressed', 'true');
});
