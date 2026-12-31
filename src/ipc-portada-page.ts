/**
 * Gráfico del IPC de la portada (FACT-55): la variación anual del IPC general, mes a mes, con los datos de la
 * consulta «serie» y los avisos de último dato bueno y de cambios que la acompañan (cabecera X-Ipc-Estado).
 *
 * El documento de la portada no cambia ni un byte (sus pruebas lo fijan y su presupuesto de bytes no deja sitio):
 * el script de exploración que ya pide la portada (public/explore.js) carga este, que añade la sección al final de
 * <main> y su hoja a la cabecera, y dibuja el gráfico con las mismas funciones que «Relaciones»
 * (src/relaciones-view.ts). El navegador solo pide la consulta «serie» al propio sitio; nunca al INE.
 */
import { DATA_TABLE, FIGURE, RELACIONES_STYLE } from './relaciones-page.js';
import { CLIENT_FUNCTIONS, finAnual, LOADER, montarPortada, scriptOf } from './relaciones-view.js';
import { cargaIdioma } from './i18n.js';
import { EXPLORE_TAG } from './render.js';
import { SERIE_PATH } from './serie.js';

/** Ruta del script (la pide public/explore.js con la misma ruta, relativa a la portada). */
export const PORTADA_IPC_PATH = '/ipc-portada.js';

/**
 * Ajustes de la sección en la portada, detrás de la hoja de «Relaciones» (mismos tokens). La portada solo tiene tres
 * tamaños de letra (12,8 px en los gráficos, 16 px y el dato clave): el texto del SVG va todo a 12,8 px (el gráfico
 * se dibuja a escala 1) y el resto, al tamaño base.
 */
export const PORTADA_STYLE =
  '<style>.ipc-portada{--ipc-font-size-chart:.8rem}' +
  '.ipc-portada h2{font-size:var(--font-size-base);font-weight:700;color:var(--color-text);margin:var(--space-0)}' +
  '.ipc-portada .conclusion{font-size:var(--font-size-base);font-weight:400;color:var(--color-text-muted);margin-bottom:var(--space-2)}' +
  '.ipc-portada .rel-svg{font-size:var(--ipc-font-size-chart)}' +
  '.ipc-portada .rel-axis,.ipc-portada .rel-end-name,.ipc-portada .rel-peak{font-size:inherit}' +
  '.ipc-portada .rel-source{font-size:var(--font-size-base)}</style>';

/** Reglas de la hoja de «Relaciones» para su propia cabecera: en la portada no van (su cabecera no cambia). */
export const HEADER_RULES = '.brand{text-decoration:none}.site-header nav a[aria-current]{color:var(--color-text);text-decoration-thickness:2px}';

/**
 * La tabla de la sección, siempre a la vista (como en la portada publicada): la tabla de «Relaciones» sin botón, con su
 * propia clase de caja. En la portada `.table-card` es solo la tabla de IPC frente a salarios (#datos); esta caja
 * repite su aspecto con los mismos tokens.
 */
export const PORTADA_TABLE = `<div class="ipc-tabla" id="rel-tabla" data-testid="chart-table" role="region" aria-label="Tabla de datos del gráfico" tabindex="0">${DATA_TABLE}</div>`;

/** Selección de tramo: «Desde» y «Hasta» (los meses los pone el script) y «Ver todo». */
export const ZOOM_CONTROLS =
  '<div class="rel-zoom" role="group" aria-label="Tramo de fechas">' +
  '<label for="rel-desde">Desde</label><select id="rel-desde" data-testid="ipc-chart-tramo"></select>' +
  '<label for="rel-hasta">Hasta</label><select id="rel-hasta" data-testid="ipc-chart-tramo"></select>' +
  '<button type="button" class="rel-toggle" id="rel-todo">Ver todo</button></div>';

const ZOOM_STYLE =
  '<style>.rel-zoom{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2) var(--space-4)}' +
  '.rel-zoom label{font-size:var(--font-size-base);font-weight:700;color:var(--color-text)}' +
  '.rel-zoom select{font:inherit;font-size:var(--font-size-base);color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2);max-width:100%;min-width:0}' +
  '.rel-zoom select:focus-visible{outline:var(--space-1) solid var(--color-accent);outline-offset:var(--border-width)}</style>';

/**
 * Caja de la tabla: muestra todos los meses a su altura natural, sin desplazamiento vertical interno, para que ninguna
 * fila oculta quede debajo del pie (VISUAL-1); solo se desplaza en horizontal si no cabe. El mes no se parte.
 */
const TABLE_STYLE =
  '<style>.ipc-tabla{background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);' +
  'margin-block:var(--space-4) var(--space-0);overflow-x:auto;width:100%;max-width:var(--rel-table-max)}' +
  '.ipc-tabla td:first-child{white-space:nowrap}</style>';

/** Hojas que se añaden a la cabecera de la portada: la de «Relaciones» sin sus reglas de cabecera y los ajustes. */
export const PORTADA_IPC_STYLE = RELACIONES_STYLE.replace(HEADER_RULES, '') + TABLE_STYLE + ZOOM_STYLE + PORTADA_STYLE;

/** La sección que se añade al final de <main>: título, el gráfico de «Relaciones» (con sus avisos) y su tabla. */
export const PORTADA_IPC_HTML =
  '<section class="rel-card ipc-portada" id="ipc" aria-labelledby="ipc-titulo" data-testid="seccion-ipc">' +
  '<h2 id="ipc-titulo">Variación anual del IPC general, mes a mes</h2>' +
  '<div class="rel-card" data-testid="ipc-chart">' +
  ZOOM_CONTROLS +
  FIGURE +
  PORTADA_TABLE +
  '</div></section>';

/** Funciones del script de la portada: las de «Relaciones» y las propias, en orden. */
export const PORTADA_FUNCTIONS = [...CLIENT_FUNCTIONS, finAnual, montarPortada];

/**
 * Arranque: los textos van como literales JSON, así el script no depende de nada más. Primero carga el selector de
 * idioma (FACT-101): este script va en toda portada, con gráfico o sin él, y un fallo al montar el gráfico no lo impide.
 */
const BOOT = `${cargaIdioma()}montarPortada(document,${JSON.stringify({ estilo: PORTADA_IPC_STYLE, html: PORTADA_IPC_HTML })},${JSON.stringify(SERIE_PATH.slice(1))},${LOADER},window);`;

/** Script de la portada (/ipc-portada.js). */
export const PORTADA_IPC_SCRIPT = scriptOf(PORTADA_FUNCTIONS, BOOT);

/** Etiqueta que carga el gráfico del IPC cuando la portada no lleva el script de exploración (que ya lo carga). */
export const PORTADA_IPC_TAG = `<script src="${PORTADA_IPC_PATH.slice(1)}" defer></script>`;

/**
 * Portada servida → portada con el gráfico del IPC. Si la portada no tiene el gráfico de IPC frente a salarios (sin
 * datos de salarios, o el aviso de datos no disponibles), tampoco pide public/explore.js, que es quien carga el gráfico
 * del IPC: entonces se añade su script antes de </body>. El gráfico del IPC no depende de la otra serie.
 */
export function conGraficoIpc(html: string): string {
  if (html.includes(EXPLORE_TAG)) return html;
  return html.replace('</body>', () => `${PORTADA_IPC_TAG}</body>`);
}
