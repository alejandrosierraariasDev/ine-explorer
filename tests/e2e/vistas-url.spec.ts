import { expect, test, type Page } from '@playwright/test';

// FACT-94: las 6 vistas que guardan sus filtros en la dirección, cada una en su página propia (se entra por su enlace
// `nav-*` de la portada). Cada filtro `filtro-*` cambia la dirección; una dirección con un territorio que no existe, o
// con un periodo o tramo que no existe, abre con el valor por defecto y sin mensaje de error; y nada desborda la página.
// Los datos de renta y paro se sustituyen en el navegador por unos de prueba (no son cifras del INE), como en
// relaciones-dispersion.spec.ts: la web publicada sin conexión al INE no los trae.
const NOMBRES = ['Andalucía', 'Aragón', 'Canarias', 'Cataluña', 'Galicia', 'Madrid, Comunidad de'];
const cruce = (periodo: string, d: number): unknown => ({
  periodo,
  indicador_a: { id: 'renta-neta-media-persona', nombre: 'Renta neta media por persona', unidad: '€' },
  indicador_b: { id: 'tasa-paro', nombre: 'Tasa de paro (media anual)', unidad: '%' },
  fuente: 'prueba',
  fecha_descarga: '2026-12-01',
  total_territorios: NOMBRES.length,
  territorios: NOMBRES.map((nombre, i) => ({ codigo: `t${i}`, nombre, valor_a: 11000 + i * 450 + d, valor_b: 20 - i - d / 100 })),
});
const CRUCES: Record<string, unknown> = { '2021': cruce('2021', 0), '2022': cruce('2022', 100) };

const VISTAS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['nav-ipc', ['filtro-territorio', 'filtro-periodo']],
  ['nav-dispersion', ['filtro-territorio', 'filtro-periodo']],
  ['nav-calor', ['filtro-territorio', 'filtro-periodo', 'filtro-tramo']],
  ['nav-areas', ['filtro-territorio', 'filtro-periodo']],
  ['nav-piramide', ['filtro-territorio', 'filtro-periodo', 'filtro-tramo']],
  ['nav-explorador', ['filtro-territorio', 'filtro-periodo']],
];

async function datosDePrueba(page: Page): Promise<void> {
  await page.route('**/data/cruce/renta-neta-media-persona/tasa-paro.json', (r) => r.fulfill({ json: CRUCES['2022'] }));
  await page.route('**/data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', (r) => r.fulfill({ json: { periodos: ['2021', '2022'], cruces: CRUCES } }));
  await page.route(/\/data\/cruce\/renta-neta-media-persona\/tasa-paro\/20\d\d\.json$/, (r) => r.fulfill({ json: CRUCES[r.request().url().slice(-9, -5)] }));
}

/** Dirección (relativa) de la vista, leída de su enlace en la portada. */
async function direccion(page: Page, nav: string): Promise<string> {
  await page.goto('./');
  return (await page.getByTestId(nav).getAttribute('href')) as string;
}

/** Abre la vista y espera a que cada filtro tenga sus opciones; devuelve el valor de cada uno. */
async function abrir(page: Page, href: string, filtros: readonly string[], search = ''): Promise<string[]> {
  await page.goto(`${href}${search}`);
  for (const t of filtros) await expect(page.getByTestId(t).locator('option').nth(1)).toBeAttached();
  await expect(page.getByTestId('vista-principal')).toHaveCount(1);
  return Promise.all(filtros.map((t) => page.getByTestId(t).inputValue()));
}

for (const [nav, filtros] of VISTAS) {
  test.describe(`vista de ${nav}`, () => {
    test.beforeEach(({ page }) => datosDePrueba(page));
    test('entrar por su enlace y cambiar cada filtro cambia la dirección', async ({ page }) => {
      await page.goto('./');
      await page.getByTestId(nav).click();
      await abrir(page, page.url(), filtros);
      for (const t of filtros) {
        const antes = page.url();
        const otro = await page.getByTestId(t).locator('option:not([disabled])').evaluateAll((os, actual) => (os as HTMLOptionElement[]).map((o) => o.value).find((v) => v !== actual), await page.getByTestId(t).inputValue());
        await page.getByTestId(t).selectOption(otro as string);
        await expect.poll(() => page.url()).not.toBe(antes);
      }
    });
    test('un territorio, un periodo o un tramo que no existen abren con los valores por defecto y sin error', async ({ page }) => {
      const href = await direccion(page, nav);
      const defecto = await abrir(page, href, filtros);
      for (const search of ['?territorio=territorio-inexistente', '?periodo=valor-inexistente&tramo=valor-inexistente', '?territorio=%25%25%25&periodo=%25%25%25']) {
        expect(await abrir(page, href, filtros, search), search).toEqual(defecto);
        await expect(page.getByTestId('mensaje-error')).toHaveCount(0);
      }
    });
    for (const width of [375, 768, 1280]) {
      test(`a ${width} px, con un territorio que no existe, la página no desborda`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        const href = await direccion(page, nav);
        await abrir(page, href, filtros, '?territorio=territorio-inexistente');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      });
    }
  });
}
