import { expect, test } from '@playwright/test';

// FACT-73: el enlace «Relaciones» de la cabecera lleva a la página «Relaciones», que también trae el gráfico de
// ocupados por sector con su control de unidad y su leyenda, y los dos funcionan.
test('desde la portada, el enlace «Relaciones» lleva al gráfico de ocupados por sector y el control y la leyenda funcionan', async ({ page }) => {
  await page.goto('./');
  await page.locator('header').getByRole('link', { name: 'Relaciones' }).click();
  await expect(page).toHaveURL(/relaciones/);
  const grafico = page.getByTestId('grafico-ocupados-sector');
  await expect(grafico.locator('svg')).toBeVisible();
  await expect(page.getByTestId('unidad-opcion-miles')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('unidad-opcion-porcentaje').click();
  await expect(page.getByTestId('eje-y-etiqueta').last()).toHaveText('100 %');
  await page.getByTestId('leyenda-entrada-industria').click();
  await expect(page.getByTestId('leyenda-entrada-industria')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('area-industria')).toHaveCount(0);
  await page.getByTestId('leyenda-entrada-industria').click();
  await expect(page.getByTestId('area-industria')).toHaveCount(1);
});
