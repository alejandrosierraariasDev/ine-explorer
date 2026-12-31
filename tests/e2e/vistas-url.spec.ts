import { expect, test, type Page, type Route } from '@playwright/test';

// FACT-94: las 6 vistas que guardan sus filtros en la dirección, cada una en su página propia (se entra por su enlace
// `nav-*` de la portada). Cada filtro `filtro-*` cambia la dirección; una dirección con un territorio que no existe, o
// con un periodo o tramo que no existe, abre con el valor por defecto y sin mensaje de error; y nada desborda la página.
// Los datos de renta y paro se sustituyen en el navegador por unos de prueba (no son cifras del INE), como en
// relaciones-dispersion.spec.ts: la web publicada sin conexión al INE no los trae. Los ocupados y la pirámide de otro
// territorio son los de España, y la pirámide ofrece dos años más entre los suyos (con solo dos, cada lista de años
// tiene deshabilitado el único otro: el de la otra lista).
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

/** La dirección de los datos de España de una de un territorio (con o sin años): la muestra de España sirve para todos. */
const deEspana = (url: string): string => {
  const ruta = url.split('?')[0] ?? url;
  return `${ruta.slice(0, ruta.lastIndexOf('/') + 1)}espana.json`;
};

/** Los años servidos y, entre el primero y el último, dos más: así cada lista de años tiene otro que elegir. */
const masAnios = (anios: number[]): number[] => {
  const [a, b] = [Math.min(...anios), Math.max(...anios)];
  return Array.from(new Set([...anios, Math.round(a + (b - a) / 3), Math.round(a + (2 * (b - a)) / 3)])).sort((x, y) => x - y);
};

/** Los datos de España de la pirámide, leídos una sola vez por prueba (no se lee una respuesta ya cerrada). */
type Piramide = { anios: number[]; anios_disponibles?: number[] };
let espana: Promise<Piramide | null> | null = null;

/** La pirámide servida de España, con los años pedidos (si se piden) y con más años que elegir. */
async function piramideDePrueba(r: Route): Promise<void> {
  const url = new URL(r.request().url());
  const base = url.href.replace(/\/data\/piramide\/.*$/, '/data/piramide/espana.json');
  espana ??= r.fetch({ url: base }).then(async (res) => (res.ok() ? ((await res.json()) as Piramide) : null));
  const datos = await espana;
  if (!datos) return r.fulfill({ status: 404 });
  const m = /\/(\d{4})-(\d{4})\.json$/.exec(url.pathname);
  const pedidos = m ? [Number(m[1]), Number(m[2])] : ['anio1', 'anio2'].map((k) => Number(url.searchParams.get(k)));
  const anios = pedidos.every((a) => a > 0) ? pedidos : datos.anios;
  return r.fulfill({ json: { ...datos, anios, anios_disponibles: masAnios(datos.anios_disponibles ?? datos.anios) } });
}

async function datosDePrueba(page: Page): Promise<void> {
  // Los ocupados y la pirámide de otro territorio son los de España (no dependen de que el INE los sirva en esta prueba).
  await page.route(/\/data\/ocupados-sector\/(?!espana\.json)[a-z-]+\.json$/, async (r) => r.fulfill({ response: await r.fetch({ url: deEspana(r.request().url()) }) }));
  await page.route(/\/data\/piramide\/[a-z-]+(\/\d{4}-\d{4})?\.json(\?.*)?$/, piramideDePrueba);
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
    test.beforeEach(({ page }) => {
      espana = null;
      return datosDePrueba(page);
    });
    // Al acabar, las respuestas sustituidas que aún estén en curso se descartan sin dar error.
    test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));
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
