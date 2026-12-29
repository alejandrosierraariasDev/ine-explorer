import { expect, test, type Locator } from '@playwright/test';

// FACT-76: pirámide de población de la sección «Relaciones», con los datos servidos por la app (consulta «piramide»).

const ANCHOS = [360, 768, 1280];

/** Caja del elemento en la página (falla si no se ve). */
async function caja(l: Locator): Promise<{ x: number; width: number }> {
  const b = await l.boundingBox();
  expect(b).not.toBeNull();
  return b ?? { x: -1, width: 0 };
}

for (const ancho of ANCHOS) {
  test(`la pirámide se ve completa y sin scroll horizontal a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    await page.goto('relaciones.html');
    const piramide = page.getByTestId('piramide');
    await expect(piramide).toBeVisible();
    const etiquetas = page.getByTestId('piramide-etiqueta-edad');
    const n = await etiquetas.count();
    expect(n).toBeGreaterThan(1);
    await expect(page.locator('.pir-barra[data-sexo="hombres"]')).toHaveCount(n);
    await expect(page.locator('.pir-contorno[data-sexo="mujeres"]')).toHaveCount(n);
    await expect(page.getByTestId('piramide-leyenda-entrada')).toHaveCount(2);
    const p = await caja(piramide);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x + p.width).toBeLessThanOrEqual(ancho);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scroll).toBeLessThanOrEqual(ancho);
  });
}

test('los hombres van a la izquierda de su etiqueta y las mujeres a la derecha, y la leyenda marca barra y contorno', async ({ page }) => {
  await page.goto('relaciones.html');
  const e = await caja(page.getByTestId('piramide-etiqueta-edad').first());
  const h = await caja(page.locator('.pir-barra[data-sexo="hombres"]').first());
  const m = await caja(page.locator('.pir-barra[data-sexo="mujeres"]').first());
  expect(h.x + h.width).toBeLessThanOrEqual(e.x);
  expect(m.x).toBeGreaterThanOrEqual(e.x + e.width);
  await expect(page.getByTestId('piramide-leyenda-marca-barra')).toBeVisible();
  await expect(page.getByTestId('piramide-leyenda-marca-contorno')).toBeVisible();
});

test('los selectores de territorio y de año están y los dos años no pueden ser el mismo', async ({ page }) => {
  await page.goto('relaciones.html');
  await expect(page.getByTestId('piramide-bloque').getByTestId('filtro-territorio')).toHaveValue('espana');
  const inicio = page.getByTestId('piramide-bloque').getByTestId('filtro-tramo');
  const final = page.getByTestId('piramide-bloque').getByTestId('filtro-periodo');
  await expect(page.getByTestId('pyramid-chart')).toBeVisible();
  const primero = await inicio.inputValue();
  const ultimo = await final.inputValue();
  expect(primero).not.toBe(ultimo);
  await expect(inicio.locator(`option[value="${ultimo}"]`)).toBeDisabled();
  await expect(final.locator(`option[value="${primero}"]`)).toBeDisabled();
});
