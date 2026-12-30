import { expect, test, type Page } from '@playwright/test';

// FACT-101: el idioma viaja en la dirección (?lang=en|es) junto a lo que ya guardaba (filtros, territorio y periodo).
// En la portada el selector lo carga ipc-portada.js, que va en toda portada, con el gráfico o sin él.
const FILTROS = 'sexo=mujeres&territorio=galicia&periodo=2023';

const params = (page: Page): URLSearchParams => new URL(page.url()).searchParams;
const activo = (page: Page) => page.getByTestId('active-language');

async function sinIdioma(page: Page): Promise<Record<string, string>> {
  const p = params(page);
  p.delete('lang');
  return Object.fromEntries(p);
}

test('portada: English añade lang=en y conserva lo que ya llevaba; atrás vuelve a español y adelante a inglés', async ({ page }) => {
  await page.goto(`./?${FILTROS}`);
  await expect(activo(page)).toHaveText('es');
  const antes = await sinIdioma(page);
  await page.getByTestId('lang-option-en').click();
  await expect(page).toHaveURL(/[?&]lang=en(&|$)/);
  await expect(activo(page)).toHaveText('en');
  expect(await sinIdioma(page)).toEqual(antes);
  await page.goBack();
  await expect(activo(page)).toHaveText('es');
  expect(await sinIdioma(page)).toEqual(antes);
  await page.goForward();
  await expect(activo(page)).toHaveText('en');
  expect(await sinIdioma(page)).toEqual(antes);
  await page.getByTestId('lang-option-es').click();
  await expect(page).toHaveURL(/[?&]lang=es(&|$)/);
  await expect(activo(page)).toHaveText('es');
  expect(await sinIdioma(page)).toEqual(antes);
});

test('portada: la dirección en inglés abierta en otra pestaña se muestra en inglés con lo mismo', async ({ context }) => {
  const page = await context.newPage();
  await page.goto(`./?lang=en&${FILTROS}`);
  await expect(activo(page)).toHaveText('en');
  expect(params(page).get('sexo')).toBe('mujeres');
  expect(params(page).get('territorio')).toBe('galicia');
  expect(params(page).get('periodo')).toBe('2023');
});

test('portada: sin idioma en la dirección se muestra en español', async ({ page }) => {
  await page.goto('./');
  await expect(activo(page)).toHaveText('es');
  await page.goto(`./?${FILTROS}`);
  await expect(activo(page)).toHaveText('es');
});

for (const ruta of ['relaciones.html', 'explorador.html']) {
  test(`${ruta}: English añade lang=en y conserva los parámetros que ya llevaba`, async ({ page }) => {
    await page.goto(ruta);
    await expect(activo(page)).toHaveText('es');
    const antes = await sinIdioma(page);
    await page.getByTestId('lang-option-en').click();
    await expect(page).toHaveURL(/[?&]lang=en(&|$)/);
    await expect(activo(page)).toHaveText('en');
    expect(await sinIdioma(page)).toEqual(antes);
    await page.goBack();
    await expect(activo(page)).toHaveText('es');
  });
}
