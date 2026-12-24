/**
 * Cuadrícula de calor de la tasa de paro en la portada (FACT-67): la sección «Relaciones», con la misma tarjeta, las
 * mismas funciones del sistema de gráficos y la misma consulta «comparar territorios» que la página «Relaciones».
 *
 * El documento de la portada no cambia: el script de exploración que ya pide la portada (public/explore.js) carga este
 * y, si la portada no lleva ese script, se añade su etiqueta antes de </body> (`conCalor`). El script añade la hoja a la
 * cabecera y la sección al final de <main> (antes de la del IPC, que sigue siendo la última) y dibuja la cuadrícula.
 */
import { PARO_CONTRATO_URL } from './comparar.js';
import { HEAT_STYLE, heatFigure } from './heatmap-page.js';
import { HEAT_FUNCTIONS, HEAT_LOADER } from './heatmap-view.js';
import { HEADER_RULES } from './ipc-portada-page.js';
import { RELACIONES_STYLE } from './relaciones-page.js';
import { montarCalor, scriptOf } from './relaciones-view.js';
import { AREAS_STYLE, SECCION_RELACIONES } from './ocupados-page.js';
import { enRelaciones } from './relaciones-portada.js';
import { EXPLORE_TAG } from './render.js';

/** Ruta del script (la pide public/explore.js con la misma ruta, relativa a la portada). */
export const HEAT_PORTADA_PATH = '/heatmap-portada.js';

/**
 * Datos de la cuadrícula: la consulta «comparar territorios» de la tasa de paro en la dirección del contrato
 * (`data/comparar/{indicador}.json`), relativa a la portada. La página «Relaciones» pide la misma respuesta en
 * `comparar/`, porque allí solo se pide a `data/` la consulta «serie».
 */
export const HEAT_DATA_PATH = PARO_CONTRATO_URL;

/**
 * Ajustes en la portada (con el id de la sección, por encima de las hojas que llegan después): solo los tamaños de letra
 * que ya tiene la portada, 12,8 px en el texto del SVG y el tamaño base en el resto.
 */
export const HEAT_PORTADA_STYLE =
  '<style>#relaciones{--ipc-font-size-chart:.8rem}' +
  '#relaciones h2,#relaciones h3{font-size:var(--font-size-base);font-weight:700;color:var(--color-text);margin:var(--space-0)}' +
  '#relaciones .conclusion{font-size:var(--font-size-base);margin-bottom:var(--space-2)}' +
  '#relaciones .heat-svg{font-size:var(--ipc-font-size-chart)}#relaciones .rel-axis{font-size:inherit}' +
  '#relaciones .rel-source,#relaciones .heat-conclusion,#relaciones .heat-tabla{font-size:var(--font-size-base)}</style>';

/**
 * Hojas del bloque: la de «Relaciones» sin sus reglas de cabecera, la de la cuadrícula y los ajustes; y la de la sección
 * común (la de los ocupados, con la de la dispersión), por si es este script el que crea la sección.
 */
export const HEAT_PORTADA_ESTILO = RELACIONES_STYLE.replace(HEADER_RULES, '') + HEAT_STYLE + HEAT_PORTADA_STYLE + AREAS_STYLE;

/** Bloque de la cuadrícula en la sección «Relaciones» de la portada: su tarjeta, con su frase, su tabla y su fuente. */
export const HEAT_PORTADA_HTML = '<div class="rel-card heat-card oc-bloque" data-testid="heatmap-section">' + heatFigure('h3', true) + '</div>';

/** Funciones del script: las del mapa de calor del sistema de gráficos y el montaje en la portada. */
export const HEAT_PORTADA_FUNCTIONS = [...HEAT_FUNCTIONS, enRelaciones, montarCalor];

const BOOT = `var heatEstado=null;montarCalor(document,${JSON.stringify({ estilo: HEAT_PORTADA_ESTILO, html: HEAT_PORTADA_HTML, url: HEAT_DATA_PATH, seccion: SECCION_RELACIONES })},${HEAT_LOADER},window,function(){return heatEstado});`;

/** Script de la portada (/heatmap-portada.js). */
export const HEAT_PORTADA_SCRIPT = scriptOf(HEAT_PORTADA_FUNCTIONS, BOOT);

/** Etiqueta que carga la cuadrícula cuando la portada no lleva el script de exploración (que ya la carga). */
export const HEAT_PORTADA_TAG = `<script src="${HEAT_PORTADA_PATH.slice(1)}" defer></script>`;

/** Portada servida → portada con la cuadrícula: sin script de exploración, se añade su etiqueta antes de </body>. */
export function conCalor(html: string): string {
  if (html.includes(EXPLORE_TAG)) return html;
  return html.replace('</body>', () => `${HEAT_PORTADA_TAG}</body>`);
}
