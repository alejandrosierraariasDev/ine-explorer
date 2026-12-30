import { expect, test, type Page } from '@playwright/test';

// FACT-108: el idioma elegido se conserva al pasar a otra pantalla. Con English, el enlace pulsado lleva lang=en y la
// página siguiente se abre en inglés; con Español los enlaces no cambian.
async function enIngles(page: Page): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('lang-option-en')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('active-language')).toHaveText('en');
}

test('portada en English → Relaciones se abre en inglés', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('lang-option-en').click();
  await page.locator('header').getByRole('link', { name: 'Relationships', exact: true }).first().click();
  await expect(page).toHaveURL(/relaciones\.html\?(.*&)?lang=en/);
  await enIngles(page);
  await expect(page.locator('header nav')).toContainText('Relationships');
});

test('portada en English → Explorador en inglés, y Español lo devuelve a español', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('lang-option-en').click();
  await page.getByTestId('nav-explorador').click();
  await expect(page).toHaveURL(/explorador\.html\?(.*&)?lang=en/);
  await enIngles(page);
  await expect(page.locator('header nav')).toContainText('Explorer');
  await page.getByTestId('lang-option-es').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.getByTestId('lang-option-es')).toHaveAttribute('aria-pressed', 'true');
});

test('con Español, el enlace a Relaciones no lleva idioma y la página sigue en español', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('nav-relaciones').click();
  await expect(page).toHaveURL(/relaciones\.html$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});
