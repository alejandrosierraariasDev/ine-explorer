import { expect, test } from '@playwright/test';

// FACT-76: pirámide de población de la sección «Relaciones», con los datos servidos por la app (consulta «piramide»).

const ANCHOS = [360, 768, 1280];

for (const ancho of ANCHOS) {
  test(`la pirámide se ve completa y sin scroll horizontal a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.goto('relaciones.html');
    const piramide = page.getByTestId('piramide');
    await expect(piramide).toBeVisible();
    const etiquetas = page.getByTestId('piramide-etiqueta-edad');
    const n = await etiquetas.count();
    expect(n).toBeGreaterThan(1);
    await expect(page.getByTestId('piramide-barra-hombres')).toHaveCount(n);
    await expect(page.getByTestId('piramide-contorno-mujeres')).toHaveCount(n);
    await expect(page.getByTestId('piramide-leyenda-entrada')).toHaveCount(2);
    const caja = await piramide.boundingBox();
    expect(caja).not.toBeNull();
    expect((caja?.x ?? -1) >= 0 && (caja?.x ?? 0) + (caja?.width ?? 0) <= ancho).toBe(true);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scroll).toBeLessThanOrEqual(ancho);
  });
}

test('los hombres van a la izquierda de su etiqueta y las mujeres a la derecha, y la leyenda marca barra y contorno', async ({ page }) => {
  await page.goto('relaciones.html');
  const etiqueta = await page.getByTestId('piramide-etiqueta-edad').first().boundingBox();
  const hombres = await page.getByTestId('piramide-barra-hombres').first().boundingBox();
  const mujeres = await page.getByTestId('piramide-barra-mujeres').first().boundingBox();
  expect((hombres?.x ?? 0) + (hombres?.width ?? 0)).toBeLessThanOrEqual(etiqueta?.x ?? 0);
  expect(mujeres?.x ?? 0).toBeGreaterThanOrEqual((etiqueta?.x ?? 0) + (etiqueta?.width ?? 0));
  await expect(page.getByTestId('piramide-leyenda-marca-barra')).toBeVisible();
  await expect(page.getByTestId('piramide-leyenda-marca-contorno')).toBeVisible();
});
