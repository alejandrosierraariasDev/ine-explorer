import { expect, test, type Locator, type Page } from '@playwright/test';

// FACT-100: el selector de idioma está en la cabecera común de todas las páginas de ine-explorer, visible y sin pisar
// la marca ni los enlaces, a 375, 768 y 1280 px; y la cabecera de «Relaciones» enlaza también con «Explorador».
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
    });
  }
}

test('la cabecera de «Relaciones» enlaza con Portada, Relaciones y Explorador', async ({ page }) => {
  await page.goto('relaciones.html');
  await expect(page.getByTestId('site-header').locator('nav a')).toHaveText(['Portada', 'Relaciones', 'Explorador']);
});

test('en la página del IPC el selector cambia el idioma con el teclado', async ({ page }) => {
  await page.goto('ipc.html');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.getByTestId('lang-option-en').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('lang-option-en')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('lang-option-es').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});
