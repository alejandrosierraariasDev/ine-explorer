import { expect, test } from '@playwright/test';

// FACT-103: «Relaciones» lleva en su documento un enlace fijo a su versión en inglés. Quien lo sigue llega a la página
// en inglés: los títulos de sus cinco gráficos dejan de estar en español y el enlace se oculta. La captura de la página
// en inglés queda adjunta al informe como evidencia.
const TITULOS_ES = [
  'Renta y paro por comunidad autónoma',
  'Población por sexo y edad',
  'Empleo por sector económico',
  'IPC general de España',
  'Tasa de paro por comunidad autónoma, en los últimos 12 trimestres',
];

test('Relaciones: el enlace «English version» abre la página en inglés, sin títulos en español', async ({ page }, info) => {
  await page.goto('relaciones.html');
  const enlace = page.locator('a.lang-alt');
  await expect(enlace).toBeVisible();
  await enlace.click();
  await expect(page).toHaveURL(/[?&]lang=en(&|$)/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(enlace).toBeHidden();
  for (let n = 1; n <= 5; n++) {
    const titulo = page.getByTestId(`rel-chart-${n}-title`).first();
    await expect(titulo).toBeVisible();
    expect(TITULOS_ES).not.toContain((await titulo.innerText()).trim());
  }
  await info.attach('relaciones-en', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
});
