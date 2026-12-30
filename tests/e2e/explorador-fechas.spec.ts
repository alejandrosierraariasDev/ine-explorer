import { expect, test } from '@playwright/test';

// FACT-108: con el IPC elegido («Líneas en el tiempo»), el Explorador muestra el último dato mensual del IPC con el
// formato del idioma y lo cambia al cambiar de idioma. Los datos son vivos: se comprueba la forma, no el mes.
test('Explorador: el último dato del IPC sale como «mes de aaaa» en español y «Month yyyy» en inglés', async ({ page }) => {
  await page.goto('explorador.html');
  await page.getByTestId('view-lines').click();
  const ultimo = page.getByTestId('explorador-ultimo-dato');
  await expect(ultimo).toHaveText(/^\p{Ll}+ de \d{4}$/u);
  await page.getByTestId('lang-option-en').click();
  await expect(ultimo).toHaveText(/^\p{Lu}\p{Ll}+ \d{4}$/u);
  await page.getByTestId('lang-option-es').click();
  await expect(ultimo).toHaveText(/^\p{Ll}+ de \d{4}$/u);
});
