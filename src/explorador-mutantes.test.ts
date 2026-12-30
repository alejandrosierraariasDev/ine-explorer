import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { fakeMcp, fixtures } from '../tests/fake.js';
import { conAyudantesDeMutacion } from '../tests/stryker-jsdom.js';
import { EXPLORADOR_HTML, EXPLORADOR_SCRIPT, EXPLORADOR_SECCION, EXPLORADOR_STYLE, INDICADORES } from './explorador-page.js';
import { pocosDatosExp, graficoExp, pintarExp, type TerritorioCruce } from './explorador-view.js';
import { CHART_STYLE } from './chart-interaccion.js';
import { FICHA_STYLE, FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';
import { VISTAS_NAV_STYLE, navVistas } from './vistas-nav.js';
import { createApp } from './server.js';

const VALORES = ['ipc', 'tasa-paro', 'renta-neta-media-persona', 'ocupados-total', 'ocupados-sector', 'poblacion'];
const OPCIONES = (inicial: string): string =>
  ['<option value="">Ninguno</option>', '<option value="ipc">IPC</option>', '<option value="tasa-paro">Tasa de paro</option>', '<option value="renta-neta-media-persona">Renta neta media</option>', '<option value="ocupados-total">Ocupados totales</option>', '<option value="ocupados-sector">Ocupados por sector</option>', '<option value="poblacion">Población</option>']
    .map((o) => (o.includes(`"${inicial}"`) ? o.replace('">', '" selected>') : o))
    .join('');
const VISTAS =
  '<div class="exp-vistas" role="group" aria-label="Vista"><button type="button" class="exp-vista" data-testid="view-scatter" data-a="tasa-paro" data-b="renta-neta-media-persona">Dispersión por territorio</button>' +
  '<button type="button" class="exp-vista" data-testid="view-lines" data-a="ipc" data-b="ocupados-total">Líneas en el tiempo</button></div>';
const CASILLAS =
  '<fieldset class="exp-indicadores" data-testid="explorador-indicadores"><legend>Indicadores elegidos</legend>' +
  '<label><input type="checkbox" value="ipc"> IPC</label> <label><input type="checkbox" value="tasa-paro" checked> Tasa de paro</label> <label><input type="checkbox" value="renta-neta-media-persona" checked> Renta neta media</label> <label><input type="checkbox" value="ocupados-total"> Ocupados totales</label> <label><input type="checkbox" value="ocupados-sector"> Ocupados por sector</label> <label><input type="checkbox" value="poblacion"> Población</label>' +
  '</fieldset>';
const SECCION =
  '<section class="exp-card" id="explorador" aria-labelledby="exp-titulo" data-testid="explorador"><h2 id="exp-titulo">Explorador</h2>' +
  '<div class="exp-controles"><div class="exp-campo" data-testid="indicator-select"><div class="exp-medida"><label for="exp-a" data-testid="selector-indicador-a"><span id="exp-a-nombre">Indicador A</span></label><select id="exp-a" data-testid="explorador-selector-a" aria-labelledby="exp-a-nombre" aria-expanded="false" aria-controls="exp-a-lista">' +
  `${OPCIONES('tasa-paro')}</select></div><ul class="exp-lista" id="exp-a-lista" role="listbox" aria-label="Opciones A" hidden></ul></div>` +
  '<div class="exp-campo" data-testid="indicator-select"><div class="exp-medida" data-testid="measure-b"><label for="exp-b" data-testid="selector-indicador-b"><span id="exp-b-nombre">Indicador B</span></label><select id="exp-b" data-testid="explorador-selector-b" aria-labelledby="exp-b-nombre" aria-expanded="false" aria-controls="exp-b-lista">' +
  `${OPCIONES('renta-neta-media-persona')}</select></div><ul class="exp-lista" id="exp-b-lista" role="listbox" aria-label="Opciones B" hidden></ul></div>` +
  '<div class="exp-campo"><div class="exp-medida"><label for="exp-territorio">Territorio</label><select id="exp-territorio" data-testid="filtro-territorio"><option value="">Todos</option>' +
  '<option value="Andalucía">Andalucía</option><option value="Aragón">Aragón</option><option value="Asturias, Principado de">Asturias, Principado de</option><option value="Balears, Illes">Balears, Illes</option>' +
  '<option value="Canarias">Canarias</option><option value="Cantabria">Cantabria</option><option value="Castilla y León">Castilla y León</option><option value="Castilla - La Mancha">Castilla - La Mancha</option>' +
  '<option value="Cataluña">Cataluña</option><option value="Comunitat Valenciana">Comunitat Valenciana</option><option value="Extremadura">Extremadura</option><option value="Galicia">Galicia</option>' +
  '<option value="Madrid, Comunidad de">Madrid, Comunidad de</option><option value="Murcia, Región de">Murcia, Región de</option><option value="Navarra, Comunidad Foral de">Navarra, Comunidad Foral de</option>' +
  '<option value="País Vasco">País Vasco</option><option value="Rioja, La">Rioja, La</option><option value="Ceuta">Ceuta</option><option value="Melilla">Melilla</option></select></div></div>' +
  '<div class="exp-campo"><div class="exp-medida"><label for="exp-periodo">Periodo</label><select id="exp-periodo" data-testid="filtro-periodo"><option value="">Más reciente</option></select></div></div></div>' +
  CASILLAS +
  VISTAS +
  '<div data-testid="datos-explorador"><div id="exp-salida" aria-live="polite" data-testid="vista-principal"></div></div></section>';
const STYLE =
  '<style>:root{--exp-measure:65ch;--exp-duration:200ms;--font-size-axis:.75rem}' +
  '.exp-card{display:grid;gap:var(--space-4);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4);min-width:0}' +
  '.exp-controles{display:flex;flex-wrap:wrap;gap:var(--space-4)}.exp-controles label{font-weight:700}' +
  '.exp-campo{position:relative;display:grid;gap:var(--space-1);align-content:start}.exp-lista{position:absolute;z-index:2;inset-inline-start:var(--space-0);top:100%;min-width:100%;margin-block:var(--space-1);margin-inline:var(--space-0);padding:var(--space-1);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);box-shadow:0 var(--space-1) var(--space-3) var(--color-bg)}' +
  '.exp-lista[hidden]{display:none}.exp-op{padding-block:var(--space-2);padding-inline:var(--space-3);border-radius:var(--radius-md);cursor:pointer;white-space:nowrap}' +
  '.exp-op[aria-selected="true"]{font-weight:700}.exp-op-activa{background:var(--color-table-head);outline:var(--border-width) solid var(--color-accent)}' +
  '.exp-controles select[aria-expanded="true"]{border-color:var(--color-accent)}' +
  '.exp-medida{display:grid;gap:var(--space-1)}.exp-controles select{font:inherit;font-weight:400;color:var(--color-text);background:var(--color-bg);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding-block:var(--space-2);padding-inline:var(--space-3)}' +
  '.exp-fuentes{list-style:none;margin:var(--space-0);padding:var(--space-0);display:grid;gap:var(--space-2);max-width:var(--exp-measure);color:var(--color-text-muted);overflow-wrap:anywhere}.exp-fuente-nombre{font-weight:700;color:var(--color-text)}' +
  '.exp-ficha{display:flex;flex-wrap:wrap;gap:var(--space-1) var(--space-4);margin-block:var(--space-1) var(--space-0);margin-inline:var(--space-0)}.exp-ficha-par{display:flex;gap:var(--space-1)}.exp-ficha dt{font-weight:700;color:var(--color-text)}.exp-ficha dt::after{content:":"}.exp-ficha dd{margin:var(--space-0);font-variant-numeric:tabular-nums}' +
  '.exp-propuesta,.exp-aviso{margin:var(--space-0);max-width:var(--exp-measure);font-weight:700}.exp-aviso{color:var(--color-text-muted)}' +
  '.exp-frase{margin:var(--space-0);max-width:var(--exp-measure);font-weight:700}.exp-chart{display:grid;gap:var(--space-4);margin:var(--space-0);min-width:0}' +
  '.exp-leyenda{display:flex;flex-wrap:wrap;gap:var(--space-4);margin:var(--space-0)}.exp-leyenda-item::before{content:"";display:inline-block;inline-size:var(--space-6);block-size:var(--space-1);margin-inline-end:var(--space-2);vertical-align:middle;background:var(--color-series-ipc)}' +
  '.exp-leyenda-1::before{background:var(--color-series-wages);block-size:var(--space-2)}' +
  '.exp-tabla{min-width:0;max-width:100%;overflow-x:auto;border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}.exp-tabla table{min-width:var(--space-0)}' +
  '.exp-linea{fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:0}.exp-linea.exp-serie-0,.exp-marca-linea.exp-serie-0{stroke:var(--color-series-ipc);fill:var(--color-series-ipc)}' +
  '.exp-linea.exp-serie-1,.exp-marca-linea.exp-serie-1{stroke:var(--color-series-wages);fill:var(--color-series-wages)}.exp-linea{fill:none}.exp-marca-linea{stroke:var(--color-bg);stroke-width:var(--border-width)}' +
  '@media (prefers-reduced-motion:no-preference){.exp-chart .exp-linea{animation:exp-trazo var(--exp-duration) ease-out both}@keyframes exp-trazo{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}}' +
  '@media (prefers-reduced-motion:reduce){.exp-chart .exp-linea{animation:none}}' +
  '.exp-grafico,.exp-caja{min-width:0;max-width:100%;overflow-x:clip}.exp-vistas{display:flex;flex-wrap:wrap;gap:var(--space-2)}.exp-vistas button{max-width:100%}.exp-campo,.exp-controles>*{min-width:0;max-width:100%}.exp-controles select{max-width:100%;min-width:0}' +
  '.exp-card,.exp-chart,.exp-frase,.exp-propuesta,.exp-aviso{overflow-wrap:anywhere}.exp-tabla table{width:100%}.exp-tabla th,.exp-tabla td{overflow-wrap:break-word;padding-inline:var(--space-2)}.exp-tabla th:first-child{width:auto;white-space:normal}.exp-tabla td{white-space:nowrap}' +
  '.exp-svg{display:block;width:100%;max-width:100%;height:auto;overflow:visible}' +
  '.exp-eje{stroke:var(--color-axis);stroke-width:var(--border-width)}.exp-marca{fill:var(--color-text-muted);font-size:var(--font-size-axis);font-variant-numeric:tabular-nums}' +
  '.exp-titulo-eje{fill:var(--color-text);font-size:var(--font-size-axis);font-weight:700}' +
  '.exp-punto{fill:var(--color-series-ipc);fill-opacity:.8;stroke:var(--color-bg);stroke-width:var(--border-width)}' +
  '.exp-punto[data-elegido="true"]{fill-opacity:1;stroke:var(--color-text);stroke-width:3px}.exp-tabla th[data-elegido="true"]{color:var(--color-accent);text-decoration:underline;text-underline-offset:.2em}</style>';

describe('Explorador: marcado exacto', () => {
  it('los valores de las opciones son los seis indicadores', () => {
    expect(INDICADORES.map(([v]) => v)).toEqual(VALORES);
    const doc = new JSDOM(EXPLORADOR_HTML).window.document;
    for (const id of ['exp-a', 'exp-b']) expect([...doc.querySelectorAll(`#${id} option`)].map((o) => o.getAttribute('value'))).toEqual(['', ...VALORES]);
  });
  it('la hoja de estilo es exacta', () => {
    expect(EXPLORADOR_STYLE).toBe(STYLE);
  });
  it('la sección es exacta', () => {
    expect(EXPLORADOR_SECCION).toBe(SECCION);
  });
  it('la página es exacta', () => {
    expect(EXPLORADOR_HTML).toBe(
      '<!doctype html>\n<html lang="es">\n' +
        '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<meta name="description" content="Compara dos indicadores del INE por territorio">' +
        '<meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="favicon.svg">' +
        `${TYPE_STYLE}<title>Explorador · compara dos indicadores</title>${PAGE_STYLE}${FICHA_STYLE}${STYLE}${CHART_STYLE}${VISTAS_NAV_STYLE}</head>\n` +
        '<body><header class="site-header"><a class="brand" href="./">ine-explorer</a><nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html">Relaciones</a><a href="explorador.html" aria-current="page">Explorador</a></nav></header>' +
        `<main><section class="headline"><h1>Compara dos indicadores por territorio</h1></section>${SECCION}${navVistas('explorador.html')}</main>${FOOTER}<script src="explorador.js" defer></script></body>\n</html>\n`,
    );
  });
});

describe('Explorador: rutas en la app', () => {
  async function get(path: string): Promise<[number, string | null, string]> {
    const app = createApp({ url: 'u', fetcher: fakeMcp(fixtures).fetcher }).listen(0);
    try {
      const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`);
      return [res.status, res.headers.get('content-type'), await res.text()];
    } finally {
      app.close();
    }
  }
  it('sirve la página con y sin extensión', async () => {
    expect(await get('/explorador.html')).toEqual([200, 'text/html; charset=utf-8', EXPLORADOR_HTML]);
    expect(await get('/explorador')).toEqual([200, 'text/html; charset=utf-8', EXPLORADOR_HTML]);
  });
  it('sirve el script', async () => {
    expect(await get('/explorador.js')).toEqual([200, 'text/javascript; charset=utf-8', EXPLORADOR_SCRIPT]);
  });
});

const montarDom = (): { d: JSDOM; a: HTMLSelectElement; b: HTMLSelectElement; pedidos: string[] } => {
  const d = new JSDOM(EXPLORADOR_HTML, { runScripts: 'outside-only', url: 'http://localhost/explorador.html' });
  const w = d.window as unknown as { fetch: unknown; eval(s: string): void };
  const pedidos: string[] = [];
  w.fetch = (u: string) => {
    pedidos.push(u);
    const cuerpo = u.endsWith('periodos.json')
      ? { periodos: ['2022', '2023'] }
      : { periodo: '2023', territorios: [1, 2, 3, 4, 5].map((i) => ({ nombre: `T${i}`, valor_a: i * 1000, valor_b: i })) };
    return Promise.resolve({ ok: true, json: () => Promise.resolve(cuerpo) });
  };
  conAyudantesDeMutacion(w, EXPLORADOR_SCRIPT);
  w.eval(EXPLORADOR_SCRIPT);
  const doc = d.window.document;
  return { d, a: doc.getElementById('exp-a') as HTMLSelectElement, b: doc.getElementById('exp-b') as HTMLSelectElement, pedidos };
};
const puntos = (d: JSDOM): number => d.window.document.querySelectorAll('[data-testid="chart-point"]').length;

describe('Explorador: cada selector escucha «change»', () => {
  const salidaDe = (d: JSDOM): string | null | undefined => d.window.document.getElementById('exp-salida')?.textContent;
  it('de inicio, tasa de paro frente a renta: dibuja el cruce del último periodo', async () => {
    const { d, a, b, pedidos } = montarDom();
    expect([a.value, b.value]).toEqual(['tasa-paro', 'renta-neta-media-persona']);
    await new Promise((r) => setTimeout(r, 20));
    expect(puntos(d)).toBe(5);
    expect(pedidos).toEqual(['data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', 'data/cruce/renta-neta-media-persona/tasa-paro/2023.json']);
  });
  it('un cambio solo en A redibuja', async () => {
    const { d, a, pedidos } = montarDom();
    await new Promise((r) => setTimeout(r, 20));
    pedidos.length = 0;
    a.value = 'ipc';
    a.dispatchEvent(new d.window.Event('change'));
    expect(salidaDe(d)).toBe('Cargando los datos del cruce…');
    expect(puntos(d)).toBe(0);
    await new Promise((r) => setTimeout(r, 20));
    expect(pedidos).toEqual(['data/cruce/renta-neta-media-persona/ipc/periodos.json', 'data/cruce/renta-neta-media-persona/ipc/2023.json', 'data/ipc-ficha.json']);
    expect(puntos(d)).toBe(5);
  });
  it('un cambio solo en B redibuja', async () => {
    const { d, b } = montarDom();
    await new Promise((r) => setTimeout(r, 20));
    b.value = 'tasa-paro';
    b.dispatchEvent(new d.window.Event('change'));
    expect(salidaDe(d)).toBe('Elige dos indicadores distintos para compararlos.');
    expect(puntos(d)).toBe(0);
  });
});


describe('Explorador: sin periodos', () => {
  it('no pide un cruce indefinido y avisa de datos insuficientes', async () => {
    const salida = { value: '', innerHTML: '', addEventListener: (): void => undefined };
    const cargar = vi.fn<(ruta: string) => Promise<unknown>>(() => Promise.resolve({ periodos: [] }));
    await pintarExp(salida, cargar, { a: 'renta', b: 'paro', nombreA: 'a', nombreB: 'b', orden: ['renta', 'paro'], vigente: () => true });
    expect(cargar.mock.calls).toEqual([['data/cruce/renta/paro/periodos.json']]);
    expect(salida.innerHTML).toBe(pocosDatosExp());
  });
});

const T = (nombre: string, valor_a: number, valor_b: number): TerritorioCruce => ({ nombre, valor_a, valor_b });

describe('Explorador: gráfico invertido exacto', () => {
  it('A en el eje y, B en el x', () => {
    expect(graficoExp([T('Uno', 10, 5), T('Dos', 20, 7.25), T('Tres', 30, 9)], true, 'Paro', 'Renta')).toBe(
      '<svg class="exp-svg" data-testid="grafico-propuesto" viewBox="0 0 640 360" role="img" aria-label="Dispersión por territorio: Paro frente a Renta">' +
        '<line class="exp-eje" x1="60" y1="300" x2="620" y2="300"/><line class="exp-eje" x1="60" y1="20" x2="60" y2="300"/>' +
        '<text class="exp-marca" x="80" y="318" text-anchor="start">5</text>' +
        '<text class="exp-marca" x="600" y="318" text-anchor="end">9</text>' +
        '<text class="exp-marca" x="54" y="280" text-anchor="end">10</text>' +
        '<text class="exp-marca" x="54" y="34" text-anchor="end">30</text>' +
        '<text class="exp-titulo-eje" x="340" y="346" text-anchor="middle">Paro</text>' +
        '<text transform="rotate(-90 14 160)" class="exp-titulo-eje" x="14" y="160" text-anchor="middle">Renta</text>' +
        '<g class="exp-punto-grupo" data-testid="grafico-punto"><circle class="exp-punto" data-testid="chart-point" data-label="Uno" data-a="5" data-b="10" cx="80" cy="280" r="6"><title>Uno: 5; 10</title></circle></g>' +
        '<g class="exp-punto-grupo" data-testid="grafico-punto"><circle class="exp-punto" data-testid="chart-point" data-label="Dos" data-a="7.25" data-b="20" cx="372.5" cy="155" r="6"><title>Dos: 7,3; 20</title></circle></g>' +
        '<g class="exp-punto-grupo" data-testid="grafico-punto"><circle class="exp-punto" data-testid="chart-point" data-label="Tres" data-a="9" data-b="30" cx="600" cy="30" r="6"><title>Tres: 9; 30</title></circle></g>' +
        '</svg>',
    );
  });
});
