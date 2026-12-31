import { PARO, RENTA } from './cruce.js';
import { LISTA_FUNCTIONS } from './explorador-lista.js';
import { HISTORIAL_SNIPPET } from './historial.js';
import { cargaIdioma } from './i18n.js';
import { REGISTRO_SNIPPET, RESPALDO_SNIPPET } from './offline.js';
import { EXPLORADOR_FUNCTIONS } from './explorador-view.js';
import { FAVICON_PATH, FICHA_STYLE, FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';
import { CHART_FUNCTIONS, CHART_STYLE } from './chart-interaccion.js';
import { montarVistas } from './explorador-vistas.js';
import { scriptOf } from './relaciones-view.js';
import { VISTAS_NAV_STYLE, navVistas } from './vistas-nav.js';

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
/** Territorios del filtro de territorio: los de los datos de «cruce» (17 comunidades autónomas, Ceuta y Melilla), con el nombre del INE. */
export const TERRITORIOS_EXP: readonly string[] = [
  'Andalucía',
  'Aragón',
  'Asturias, Principado de',
  'Balears, Illes',
  'Canarias',
  'Cantabria',
  'Castilla y León',
  'Castilla - La Mancha',
  'Cataluña',
  'Comunitat Valenciana',
  'Extremadura',
  'Galicia',
  'Madrid, Comunidad de',
  'Murcia, Región de',
  'Navarra, Comunidad Foral de',
  'País Vasco',
  'Rioja, La',
  'Ceuta',
  'Melilla',
];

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

const HEAD =
  '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<meta name="description" content="Compara dos indicadores del INE por territorio">' +
  `<meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="${FAVICON_PATH.slice(1)}">` +
  `${TYPE_STYLE}<title>Explorador · compara dos indicadores</title>${PAGE_STYLE}${FICHA_STYLE}${EXPLORADOR_STYLE}${CHART_STYLE}${VISTAS_NAV_STYLE}</head>`;

const HEADER =
  '<header class="site-header"><a class="brand" href="./">ine-explorer</a>' +
  '<nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html">Relaciones</a><a href="explorador.html" aria-current="page">Explorador</a></nav></header>';

const opcionExp = ([v, t]: readonly [string, string], inicial: string): string => `<option value="${v}"${v === inicial ? ' selected' : ''}>${t}</option>`;

/**
 * Un selector: su etiqueta «Indicador `letra`» (`for`, así solo el `<select>` lleva ese nombre), con el nombre en un `<span>` al que
 * apunta `aria-labelledby` (el `<select>` se llama exactamente así), el `<select>` (con `inicial` elegido) y, al lado, su listado
 * visible (vacío y oculto hasta abrirlo). El listado se llama «Opciones …», no como el selector: buscar «Indicador A» por su
 * etiqueta da un único control. El `<select>` lleva `testid` y su etiqueta, `alias` (otro nombre del mismo control: Playwright
 * lleva de la etiqueta a su `<select>` al elegir o leer el valor). Etiqueta y `<select>` van juntos en un envoltorio (con `marca`,
 * si la hay), fuera del cual queda el listado.
 */
interface SelectorExp {
  readonly id: string;
  readonly letra: string;
  readonly testid: string;
  readonly alias: string;
  readonly inicial: string;
  readonly marca?: string;
}

/** Primera opción de cada selector: ningún indicador elegido (mismo patrón que la opción vacía del periodo de IPC). */
export const NINGUNO = '<option value="">Ninguno</option>';

const selector = ({ id, letra, testid, alias, inicial, marca = '' }: SelectorExp): string =>
  `<div class="exp-campo" data-testid="indicator-select"><div class="exp-medida"${marca}><label for="${id}" data-testid="${alias}"><span id="${id}-nombre">Indicador ${letra}</span></label><select id="${id}" data-testid="${testid}" aria-labelledby="${id}-nombre" aria-expanded="false" aria-controls="${id}-lista">` +
  `${NINGUNO}${INDICADORES.map((i) => opcionExp(i, inicial)).join('')}</select></div>` +
  `<ul class="exp-lista" id="${id}-lista" role="listbox" aria-label="Opciones ${letra}" hidden></ul></div>`;

/** Los dos atajos de vista: dispersión (paro frente a renta) y líneas (IPC frente a ocupados totales); eligen el par y lo dibujan. */
const VISTAS =
  '<div class="exp-vistas" role="group" aria-label="Vista"><button type="button" class="exp-vista" data-testid="view-scatter" data-a="tasa-paro" data-b="renta-neta-media-persona">Dispersión por territorio</button>' +
  '<button type="button" class="exp-vista" data-testid="view-lines" data-a="ipc" data-b="ocupados-total">Líneas en el tiempo</button></div>';

/** Lista de un filtro (territorio o periodo): su etiqueta y el `<select>` con su marca de prueba y sus opciones. */
const filtroExp = (id: string, etiqueta: string, testid: string, opciones: string): string =>
  `<div class="exp-campo"><div class="exp-medida"><label for="${id}">${etiqueta}</label><select id="${id}" data-testid="${testid}">${opciones}</select></div></div>`;

/** Filtros de territorio («Todos» y cada territorio) y de periodo («Más reciente»; el script añade los periodos en común del par). */
export const FILTROS_EXP =
  filtroExp('exp-territorio', 'Territorio', 'filtro-territorio', ['<option value="">Todos</option>', ...TERRITORIOS_EXP.map((t) => `<option value="${t}">${t}</option>`)].join('')) +
  filtroExp('exp-periodo', 'Periodo', 'filtro-periodo', '<option value="">Más reciente</option>');
/** Casillas de los indicadores elegibles: marcados los dos de inicio (paro y renta); el script las mantiene al día con los selectores y la dirección. */
const CASILLAS =
  '<fieldset class="exp-indicadores" data-testid="explorador-indicadores"><legend>Indicadores elegidos</legend>' +
  INDICADORES.map(([v, t]) => `<label><input type="checkbox" value="${v}"${v === PARO || v === RENTA ? ' checked' : ''}> ${t}</label>`).join(' ') +
  '</fieldset>';

/** Sección Explorador: los dos selectores (de inicio, tasa de paro frente a renta neta media) y el hueco donde el script propone y dibuja el cruce. */
export const EXPLORADOR_SECCION =
  '<section class="exp-card" id="explorador" aria-labelledby="exp-titulo" data-testid="explorador"><h2 id="exp-titulo">Explorador</h2>' +
  `<div class="exp-controles">${selector({ id: 'exp-a', letra: 'A', testid: 'explorador-selector-a', alias: 'selector-indicador-a', inicial: PARO })}${selector({ id: 'exp-b', letra: 'B', testid: 'explorador-selector-b', alias: 'selector-indicador-b', inicial: RENTA, marca: ' data-testid="measure-b"' })}${FILTROS_EXP}</div>` +
  CASILLAS +
  VISTAS +
  '<div data-testid="datos-explorador"><div id="exp-salida" aria-live="polite" data-testid="vista-principal"></div></div></section>';

/** Página «Explorador»: marcado fijo; el script pone la propuesta y el gráfico. */
export const EXPLORADOR_HTML = `<!doctype html>
<html lang="es">
${HEAD}
<body>${HEADER}<main><section class="headline"><h1>Compara dos indicadores por territorio</h1></section>${EXPLORADOR_SECCION}${navVistas('explorador.html')}</main>${FOOTER}<script src="${EXPLORADOR_SCRIPT_PATH.slice(1)}" defer></script></body>
</html>
`;

/** Carga un fichero JSON; un 404 (sin datos en común) es `null` y cualquier otro no-2xx, un error. */
export const LOADER_EXPLORADOR = "function(u){return fetch(u).then(function(r){if(r.status===404)return null;if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})}";

/** Indicadores que pueden ir en la dirección del Explorador (JSON): sus valores, en el orden de los selectores. */
const VALIDOS_EXP = JSON.stringify(INDICADORES.map(([v]) => v));

/** Script del Explorador (/explorador.js): las funciones, los listados de los dos selectores y su arranque (que carga también el selector de idioma, lang.js). */
export const EXPLORADOR_SCRIPT = RESPALDO_SNIPPET + '\n' + scriptOf(
  [...EXPLORADOR_FUNCTIONS, ...LISTA_FUNCTIONS, ...CHART_FUNCTIONS, montarVistas],
  `${cargaIdioma()}montarUrlExp(document,window,${VALIDOS_EXP},${JSON.stringify(TERRITORIOS_EXP)});montarCasillasExp(document,window,${VALIDOS_EXP});montarLista(document,'exp-a');montarLista(document,'exp-b');activarChart(document.getElementById('exp-salida'));montarVistas(document);montarExp(document,${LOADER_EXPLORADOR},${JSON.stringify(EXPLORADOR_ORDEN)},${JSON.stringify(Object.fromEntries(INDICADORES))},location.search);`,
) + HISTORIAL_SNIPPET + REGISTRO_SNIPPET;
