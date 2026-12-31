import { expect, test, type Page } from '@playwright/test';

// FACT-55: la página «Relaciones» publicada (la web estática que sirve baseURL) dibuja el gráfico del IPC solo con la
// consulta «serie» del propio sitio: ni el INE, ni otro origen, ni el antiguo fichero propio. La respuesta de «serie»
// se sustituye en el navegador cuando la prueba necesita unos datos concretos (datos de prueba, no cifras del INE).
const SERIE = '**/data/serie/ipc-general/espana.json';
const TRES = {
  indicador: 'IPC general. Variación anual',
  territorio: 'España',
  unidad: '%',
  fuente: 'prueba',
  fecha_descarga: '2026-12-01',
  desde: '2021-01',
  hasta: '2021-03',
  datos: [
    { periodo: '2021-01', valor: 0.5 },
    { periodo: '2021-02', valor: -0.1 },
    { periodo: '2021-03', valor: 1.3 },
  ],
};

async function open(page: Page): Promise<string[]> {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('relaciones.html');
  await expect(page.getByTestId('grafico-ipc')).toBeVisible();
  return requests;
}

test('«Relaciones» publicada pide la consulta «serie» al propio sitio y ninguna otra fuente de datos @smoke', async ({ page, baseURL }) => {
  const requests = await open(page);
  const origin = new URL(String(baseURL)).origin;
  expect(requests.filter((u) => new URL(u).origin !== origin)).toEqual([]);
  expect(requests.filter((u) => u.endsWith('/data/serie/ipc-general/espana.json'))).toHaveLength(1);
  // Los únicos otros ficheros de datos son los del gráfico de dispersión (FACT-62: su último año; FACT-65: los años de su
  // selector y los datos de cada año), el de los ocupados por sector (FACT-73) y el de la pirámide de población (FACT-76),
  // que no alimentan el gráfico del IPC.
  const dispersion = (u: string): boolean => u.endsWith('/data/cruce/renta-neta-media-persona/tasa-paro.json') || /\/data\/cruce\/renta-neta-media-persona\/tasa-paro\/(periodos|\d{4})\.json$/.test(u);
  const ocupados = (u: string): boolean => u.endsWith('/data/ocupados-sector/espana.json');
  const piramide = (u: string): boolean => u.endsWith('/data/piramide/espana.json');
  expect(requests.filter((u) => u.includes('/data/') && !u.includes('/data/serie/') && !dispersion(u) && !ocupados(u) && !piramide(u))).toEqual([]);
  expect(requests.filter(piramide)).toHaveLength(1);
  await expect(page.getByTestId('tabla-ipc').locator('tbody tr').first()).toBeAttached();
});

test('con una «serie» de tres periodos, «Relaciones» muestra exactamente esos periodos y valores', async ({ page }) => {
  await page.route(SERIE, (route) => route.fulfill({ json: TRES }));
  await open(page);
  await expect(page.getByTestId('ipc-dato')).toHaveText(['enero de 2021: 0,5 %', 'febrero de 2021: -0,1 %', 'marzo de 2021: 1,3 %']);
  await expect(page.getByTestId('tabla-ipc').locator('tbody tr')).toHaveText(['enero de 20210,5', 'febrero de 2021-0,1', 'marzo de 20211,3']);
  await expect(page.getByTestId('frase-conclusion')).toHaveText('En marzo de 2021, la variación anual del IPC general de España fue de +1,3 %.');
  await expect(page.getByTestId('ipc-aviso')).toHaveCount(0);
});

test('en «Relaciones» los avisos de último dato bueno y de cambios salen con el estado de «serie» y el texto de siempre', async ({ page }) => {
  const estado = { ultima_descarga: '2026-11-15', fallo: true, cambios: [{ tipo: 'revisado', periodo: '2021-02', antes: -0.3, ahora: -0.1 }] };
  await page.route(SERIE, (route) => route.fulfill({ json: TRES, headers: { 'x-ipc-estado': JSON.stringify(estado) } }));
  await open(page);
  await expect(page.locator('[role="status"][aria-live="polite"]').getByTestId('ipc-aviso')).toHaveText([
    'Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE',
    'Dato revisado: febrero de 2021, antes -0,3 %, ahora -0,1 %',
  ]);
});
