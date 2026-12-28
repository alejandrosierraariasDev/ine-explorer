import { PARO, RENTA } from './cruce.js';
import { LISTA_FUNCTIONS } from './explorador-lista.js';
import { EXPLORADOR_FUNCTIONS } from './explorador-view.js';
import { FAVICON_PATH, FICHA_STYLE, FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';
import { scriptOf } from './relaciones-view.js';

/** Rutas de la página y de su script. */
export const EXPLORADOR_PATH = '/explorador.html';
export const EXPLORADOR_SCRIPT_PATH = '/explorador.js';

/** Los indicadores de la capa de datos, en el orden de los selectores. */
export const INDICADORES: ReadonlyArray<readonly [string, string]> = [
  ['ipc', 'IPC'],
  [PARO, 'Tasa de paro'],
  [RENTA, 'Renta neta media'],
  ['ocupados-total', 'Ocupados totales'],
  ['ocupados-sector', 'Ocupados por sector'],
  ['poblacion', 'Población'],
];

/**
 * Orden en que se piden los ficheros de «cruce» de un par (el de los datos guardados: renta antes que paro, IPC antes
 * que ocupados): el par se pide siempre igual sea cual sea el indicador A, y la vista sabe de qué campo sale cada eje.
 */
export const EXPLORADOR_ORDEN: readonly string[] = [RENTA, PARO, 'ipc', 'ocupados-total', 'ocupados-sector', 'poblacion'];

/** Hoja del Explorador: solo usa tokens de la página. */
export const EXPLORADOR_STYLE =
  '<style>:root{--exp-measure:65ch;--exp-duration:200ms;--font-size-axis:.75rem}' +
  '.exp-card{display:grid;gap:var(--space-4);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4);min-width:0}' +
  '.exp-controles{display:flex;flex-wrap:wrap;gap:var(--space-4)}.exp-controles label{font-weight:700}' +
  '.exp-campo{position:relative;display:grid;gap:var(--space-1);align-content:start}.exp-lista{position:absolute;z-index:2;inset-inline-start:var(--space-0);top:100%;min-width:100%;margin-block:var(--space-1);margin-inline:var(--space-0);padding:var(--space-1);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);box-shadow:0 var(--space-1) var(--space-3) var(--color-bg)}' +
  '.exp-lista[hidden]{display:none}.exp-op{padding-block:var(--space-2);padding-inline:var(--space-3);border-radius:var(--radius-md);cursor:pointer;white-space:nowrap}' +
  '.exp-op[aria-selected="true"]{font-weight:700}.exp-op-activa{background:var(--color-table-head);outline:var(--border-width) solid var(--color-accent)}' +
  '.exp-controles select[aria-expanded="true"]{border-color:var(--color-accent)}' +
  '.exp-controles select{font:inherit;color:var(--color-text);background:var(--color-bg);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding-block:var(--space-2);padding-inline:var(--space-3)}' +
  '.exp-fuentes{list-style:none;margin:var(--space-0);padding:var(--space-0);display:grid;gap:var(--space-2);max-width:var(--exp-measure);color:var(--color-text-muted);overflow-wrap:anywhere}.exp-fuente-nombre{font-weight:700;color:var(--color-text)}' +
  '.exp-propuesta,.exp-aviso{margin:var(--space-0);max-width:var(--exp-measure);font-weight:700}.exp-aviso{color:var(--color-text-muted)}' +
  '.exp-frase{margin:var(--space-0);max-width:var(--exp-measure);font-weight:700}.exp-chart{display:grid;gap:var(--space-4);margin:var(--space-0);min-width:0}' +
  '.exp-leyenda{display:flex;flex-wrap:wrap;gap:var(--space-4);margin:var(--space-0)}.exp-leyenda-item::before{content:"";display:inline-block;inline-size:var(--space-6);block-size:var(--space-1);margin-inline-end:var(--space-2);vertical-align:middle;background:var(--color-series-ipc)}' +
  '.exp-leyenda-1::before{background:var(--color-series-wages);block-size:var(--space-2)}' +
  '.exp-tabla{min-width:0;max-width:100%;overflow-x:auto;border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}.exp-tabla table{min-width:var(--space-0)}' +
  '.exp-linea{fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:0}.exp-linea.exp-serie-0,.exp-marca-linea.exp-serie-0{stroke:var(--color-series-ipc);fill:var(--color-series-ipc)}' +
  '.exp-linea.exp-serie-1,.exp-marca-linea.exp-serie-1{stroke:var(--color-series-wages);fill:var(--color-series-wages)}.exp-linea{fill:none}.exp-marca-linea{stroke:var(--color-bg);stroke-width:var(--border-width)}' +
  '@media (prefers-reduced-motion:no-preference){.exp-chart .exp-linea{animation:exp-trazo var(--exp-duration) ease-out both}@keyframes exp-trazo{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}}' +
  '@media (prefers-reduced-motion:reduce){.exp-chart .exp-linea{animation:none}}' +
  '.exp-grafico{min-width:0}.exp-svg{display:block;width:100%;max-width:100%;height:auto;overflow:visible}' +
  '.exp-eje{stroke:var(--color-axis);stroke-width:var(--border-width)}.exp-marca{fill:var(--color-text-muted);font-size:var(--font-size-axis);font-variant-numeric:tabular-nums}' +
  '.exp-titulo-eje{fill:var(--color-text);font-size:var(--font-size-axis);font-weight:700}' +
  '.exp-punto{fill:var(--color-series-ipc);fill-opacity:.8;stroke:var(--color-bg);stroke-width:var(--border-width)}</style>';

const HEAD =
  '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<meta name="description" content="Compara dos indicadores del INE por territorio">' +
  `<meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="${FAVICON_PATH.slice(1)}">` +
  `${TYPE_STYLE}<title>Explorador · compara dos indicadores</title>${PAGE_STYLE}${FICHA_STYLE}${EXPLORADOR_STYLE}</head>`;

const HEADER =
  '<header class="site-header"><a class="brand" href="./">ine-explorer</a>' +
  '<nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html">Relaciones</a><a href="explorador.html" aria-current="page">Explorador</a></nav></header>';

const opcionExp = ([v, t]: readonly [string, string], inicial: string): string => `<option value="${v}"${v === inicial ? ' selected' : ''}>${t}</option>`;

/**
 * Un selector: su etiqueta (`for`, así solo el `<select>` lleva ese nombre), el `<select>` (con `inicial` elegido) y, al
 * lado, su listado visible (vacío y oculto hasta abrirlo). El listado se llama «Opciones …», no como el selector: buscar
 * «Indicador A» por su etiqueta da un único control. El `<select>` lleva `testid` y su etiqueta, `alias` (otro nombre del
 * mismo control: Playwright lleva de la etiqueta a su `<select>` al elegir o leer el valor).
 */
const selector = (id: string, etiqueta: string, letra: string, testid: string, alias: string, inicial: string): string =>
  `<div class="exp-campo"><label for="${id}" data-testid="${alias}">${etiqueta}</label><select id="${id}" data-testid="${testid}" aria-expanded="false" aria-controls="${id}-lista">` +
  `${INDICADORES.map((i) => opcionExp(i, inicial)).join('')}</select>` +
  `<ul class="exp-lista" id="${id}-lista" role="listbox" aria-label="Opciones ${letra}" hidden></ul></div>`;

/** Sección Explorador: los dos selectores (de inicio, tasa de paro frente a renta neta media) y el hueco donde el script propone y dibuja el cruce. */
export const EXPLORADOR_SECCION =
  '<section class="exp-card" id="explorador" aria-labelledby="exp-titulo" data-testid="explorador"><h2 id="exp-titulo">Explorador</h2>' +
  `<div class="exp-controles">${selector('exp-a', 'Indicador A', 'A', 'explorer-indicator-a', 'selector-indicador-a', PARO)}${selector('exp-b', 'Indicador B', 'B', 'explorer-indicator-b', 'selector-indicador-b', RENTA)}</div>` +
  '<div id="exp-salida" aria-live="polite"></div></section>';

/** Página «Explorador»: marcado fijo; el script pone la propuesta y el gráfico. */
export const EXPLORADOR_HTML = `<!doctype html>
<html lang="es">
${HEAD}
<body>${HEADER}<main><section class="headline"><h1>Compara dos indicadores por territorio</h1></section>${EXPLORADOR_SECCION}</main>${FOOTER}<script src="${EXPLORADOR_SCRIPT_PATH.slice(1)}" defer></script></body>
</html>
`;

/** Carga un fichero JSON; un 404 (sin datos en común) es `null` y cualquier otro no-2xx, un error. */
export const LOADER_EXPLORADOR = "function(u){return fetch(u).then(function(r){if(r.status===404)return null;if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})}";

/** Script del Explorador (/explorador.js): las funciones, los listados de los dos selectores y su arranque. */
export const EXPLORADOR_SCRIPT = scriptOf(
  [...EXPLORADOR_FUNCTIONS, ...LISTA_FUNCTIONS],
  `montarLista(document,'exp-a');montarLista(document,'exp-b');montarExp(document,${LOADER_EXPLORADOR},${JSON.stringify(EXPLORADOR_ORDEN)},${JSON.stringify(Object.fromEntries(INDICADORES))});`,
);
