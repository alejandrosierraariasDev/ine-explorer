/**
 * Sección «Relaciones» de la portada (FACT-71): ocupados por sector (EPA, España, miles de personas) en un gráfico de
 * áreas apiladas, con su leyenda, la frase de conclusión, la fuente y la tabla. El documento de la portada no cambia:
 * el script del gráfico del IPC (/ipc-portada.js) carga este, que añade la sección al final de <main> y su hoja a la
 * cabecera con los datos de la consulta «ocupados-sector». El navegador solo pide esa consulta al propio sitio.
 */
import { SCATTER_STYLE, scatterFigure } from './chart.js';
import { DISPERSION_DETALLE_STYLE, DISPERSION_SCRIPT_PATH, dispersionDetalle } from './dispersion-view.js';
import { AREAS_FUNCTIONS } from './ocupados-view.js';
import { OCUPADOS_PATH, SECTORES, TERRITORIOS } from './ocupados.js';
import { EXPLORE_TAG } from './render.js';
import { scriptOf } from './relaciones-view.js';

/** Ruta del script (la pide /ipc-portada.js con la misma ruta, relativa a la portada). */
export const AREAS_PATH = '/relaciones-areas.js';

/**
 * Hoja del gráfico de dispersión de renta y paro dentro de la sección: la del componente del sistema de gráficos
 * (SCATTER_STYLE) con el texto del SVG al tamaño pequeño de la portada (12,8 px) y la nota al tamaño base.
 */
export const DISPERSION_STYLE =
  '.oc-bloque{display:grid;gap:var(--space-4);min-width:0}.oc-bloque>*{margin:var(--space-0);min-width:0}' +
  '.oc-section h3{font-size:var(--font-size-base);font-weight:700;color:var(--color-text)}' +
  '.oc-section .rel-chart{min-width:0;max-width:100%}' +
  '.oc-section .rel-figure{display:grid;gap:var(--space-4);min-width:0;padding:var(--space-0);border:var(--space-0);background:none}' +
  '.oc-section .rel-svg{display:block;width:100%;max-width:100%;height:auto;overflow:visible;font-size:var(--oc-font-size-chart)}' +
  '.oc-section .rel-grid{stroke:var(--color-grid);stroke-width:var(--border-width)}.oc-section .rel-zero{stroke:var(--color-axis);stroke-width:var(--border-width)}' +
  '.oc-section .rel-axis{fill:var(--color-text-muted);font-variant-numeric:tabular-nums}.oc-section .rel-axis-y{text-anchor:end;dominant-baseline:central}.oc-section .rel-axis-x{text-anchor:middle}' +
  SCATTER_STYLE +
  '.oc-section .rel-axis,.oc-section .rel-axis-title{font-size:inherit}' +
  '.oc-section .rel-disp-note{color:var(--color-text-muted);font-size:inherit;max-width:var(--oc-measure)}' +
  DISPERSION_DETALLE_STYLE;

/**
 * Hoja de la sección: solo tokens de la portada y los propios que declara en su :root. Todo el texto va a 16 px, salvo
 * el del SVG (12,8 px: el gráfico se dibuja a escala 1). Los colores de los sectores se distinguen también por el orden
 * de apilado y por el nombre junto al área o en la leyenda. Las celdas de la tabla no se parten (ni cabeceras ni
 * cifras): si no cabe en móvil se desplaza dentro de su caja, con la columna del trimestre fija.
 */
export const AREAS_STYLE =
  '<style>:root{--oc-agricultura:#7BC47F;--oc-industria:#E0B04A;--oc-construccion:#D9775F;--oc-servicios:#85CED1;--oc-measure:65ch;--oc-font-size-chart:.8rem;--oc-table-max:40rem;--oc-detalle-max:16rem;--oc-atenuado:.3;--oc-anim:.2s}' +
  '.oc-card{display:grid;gap:var(--space-4);min-width:0;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-4)}' +
  '.oc-section h2{font-size:var(--font-size-base);font-weight:700;color:var(--color-text);margin:var(--space-0)}' +
  '.oc-section{min-width:0}.oc-card>*{margin:var(--space-0);min-width:0}' +
  '.oc-conclusion{font-weight:700;max-width:var(--oc-measure)}.oc-sub,.oc-fuente{color:var(--color-text-muted);max-width:var(--oc-measure)}' +
  '.oc-grafico{min-width:0;max-width:100%}.oc-svg{display:block;width:100%;max-width:100%;height:auto;font-size:var(--oc-font-size-chart)}' +
  '.oc-grid{stroke:var(--color-grid);stroke-width:var(--border-width)}.oc-axis{fill:var(--color-text-muted);font-size:inherit}.oc-axis-y{text-anchor:end;dominant-baseline:central}.oc-axis-x{text-anchor:middle}.oc-axis-xv{text-anchor:end;dominant-baseline:central}' +
  '.oc-nombre{fill:var(--color-text);font-size:inherit;dominant-baseline:central}' +
  '.oc-area{stroke:var(--color-bg);stroke-width:var(--border-width);stroke-linejoin:round}' +
  '.oc-area-agricultura{fill:var(--oc-agricultura)}.oc-area-industria{fill:var(--oc-industria)}.oc-area-construccion{fill:var(--oc-construccion)}.oc-area-servicios{fill:var(--oc-servicios)}' +
  '.oc-leyenda{display:flex;flex-wrap:wrap;gap:var(--space-2) var(--space-4);margin:var(--space-0);padding:var(--space-0)}.oc-leyenda li{display:flex;align-items:center;gap:var(--space-2)}' +
  '.oc-muestra{width:var(--space-4);height:var(--space-4);border-radius:var(--space-1);flex:none}' +
  '.oc-muestra-agricultura{background:var(--oc-agricultura)}.oc-muestra-industria{background:var(--oc-industria)}.oc-muestra-construccion{background:var(--oc-construccion)}.oc-muestra-servicios{background:var(--oc-servicios)}' +
  '.oc-tabla{container-type:inline-size;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);overflow-x:auto;width:100%;max-width:var(--oc-table-max)}.oc-tabla caption{box-sizing:border-box;max-width:100cqi;position:sticky;left:var(--space-0)}' +
  '.oc-tabla table{min-width:var(--space-0)}.oc-tabla th,.oc-tabla td{padding-inline:var(--space-2);white-space:nowrap;overflow-wrap:normal}' +
  '.oc-tabla tbody th{text-align:left;font-weight:400;position:sticky;left:var(--space-0);background:var(--color-surface)}.oc-tabla thead th:first-child{position:sticky;left:var(--space-0)}' +
  '.oc-cuerpo{display:grid;gap:var(--space-4);min-width:0}.oc-cuerpo>*{margin:var(--space-0);min-width:0}.oc-aviso{max-width:var(--oc-measure)}.oc-conclusion,.oc-fuente{margin:var(--space-0)}' +
  '.oc-zona{position:relative;min-width:0}.oc-control{display:flex;flex-wrap:wrap;gap:var(--space-2)}.oc-opcion,.oc-ley-boton{font:inherit;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-2) var(--space-3);cursor:pointer;min-height:2.75rem}.oc-ley-boton{display:flex;align-items:center;gap:var(--space-2);background:none;border-color:transparent}.oc-opcion[aria-checked=true]{font-weight:700;border-color:var(--color-text)}.oc-ley-boton[aria-pressed=false]{text-decoration:line-through;opacity:var(--oc-atenuado)}.oc-opcion:focus-visible,.oc-ley-boton:focus-visible{outline:var(--border-width) solid var(--color-text);outline-offset:var(--space-1)}' +
  '.oc-territorio{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);font-weight:700;min-width:0}.oc-select{font:inherit;font-weight:400;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-2) var(--space-3);min-height:2.75rem;max-width:100%;min-width:0}.oc-select:focus-visible{outline:var(--border-width) solid var(--color-text);outline-offset:var(--space-1)}' +
  '.oc-wrap{position:relative;display:grid;gap:var(--space-4);min-width:0}.oc-ley{display:flex;align-items:center;gap:var(--space-2)}.oc-ley-in{display:flex;min-width:0}' +
  '.oc-detalle{position:absolute;top:var(--space-0);left:var(--space-0);z-index:1;box-sizing:border-box;width:max-content;max-width:min(var(--oc-detalle-max),100%);pointer-events:none;background:var(--color-surface);color:var(--color-text);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-2) var(--space-3)}.oc-detalle[hidden]{display:none}' +
  '.oc-det-tit{font-weight:700}.oc-det-fila{display:flex;justify-content:space-between;gap:var(--space-4)}.oc-det-nombre{display:flex;align-items:center;gap:var(--space-2)}.oc-det-valor{text-align:right;font-variant-numeric:tabular-nums}' +
  '.oc-det-total{font-weight:700;border-top:var(--border-width) solid var(--color-border)}.oc-guia{stroke:var(--color-text-muted);stroke-width:var(--border-width);pointer-events:none}' +
  '.oc-wrap[data-resalta] .oc-g{opacity:var(--oc-atenuado)}.oc-wrap[data-resalta=agricultura] .oc-g-agricultura,.oc-wrap[data-resalta=industria] .oc-g-industria,.oc-wrap[data-resalta=construccion] .oc-g-construccion,.oc-wrap[data-resalta=servicios] .oc-g-servicios{opacity:1}' +
  '.oc-chart{display:grid;gap:var(--space-2);min-width:0}.oc-arrastre{position:relative;min-width:0;touch-action:pan-y;user-select:none;-webkit-user-select:none;cursor:ew-resize}' +
  '.oc-pista{position:absolute;box-sizing:border-box;overflow:hidden;pointer-events:none}.oc-pista-in{position:absolute;inset:var(--space-0)}' +
  '.oc-pista-sel{position:absolute;top:var(--space-0);bottom:var(--space-0);left:var(--space-0);width:var(--space-0);background:var(--color-text-muted);opacity:var(--oc-atenuado);border-inline:var(--border-width) solid var(--color-text)}.oc-pista-texto{margin:var(--space-0);color:var(--color-text-muted);max-width:var(--oc-measure)}' +
  '.oc-tramo{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.oc-asa{display:flex;align-items:center;box-sizing:border-box;touch-action:none;user-select:none;-webkit-user-select:none;cursor:ew-resize;min-height:2.75rem;padding:var(--space-2) var(--space-3);font-variant-numeric:tabular-nums;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}.oc-asa:focus-visible{outline:var(--border-width) solid var(--color-text);outline-offset:var(--space-1)}' +
  '@keyframes oc-entra{from{opacity:0}to{opacity:1}}' +
  '@media (prefers-reduced-motion:no-preference){.oc-g{transition:opacity .2s}}@media (prefers-reduced-motion:no-preference){.oc-svg.oc-anim{animation:oc-entra var(--oc-anim) ease-out 1}}' +
  '@media (prefers-reduced-motion:reduce){.oc-svg,.oc-g{animation:none;transition:none}}.oc-hueco{display:contents}' +
  DISPERSION_STYLE +
  '</style>';

/**
 * Gráfico de dispersión de renta y paro por territorio (FACT-62): la frase de conclusión, la caja del componente de
 * dispersión del sistema de gráficos (src/chart.ts) con su nota, la fuente (ECV y EPA) y la tabla (FACT-63); lo dibuja el script de la dispersión con la respuesta de la consulta «cruce».
 */
export const DISPERSION_BLOQUE =
  '<div class="oc-bloque" data-testid="relaciones-dispersion"><h3>Renta neta media por persona y tasa de paro, por comunidad autónoma</h3>' +
  '<p class="oc-sub">Un punto por territorio (las 17 comunidades autónomas, Ceuta y Melilla), con el último año que tienen las dos series.</p>' +
  dispersionDetalle(scatterFigure('rel-dispersion', '<p class="rel-disp-note" id="rel-dispersion-aviso" role="status">Cargando los datos de renta y paro…</p>')) +
  '</div>';

/**
 * Sección «Relaciones» de la portada, común a sus bloques (FACT-63): título, el gráfico de dispersión de renta y paro
 * (con su frase, su fuente y su tabla) y un hueco por bloque, en este orden: la cuadrícula de calor (`relaciones-calor`)
 * y los ocupados por sector (`relaciones-ocupados`). La crea el primer script que llega (src/relaciones-portada.ts).
 */
export const RELACIONES_MARCO =
  '<section class="oc-section" id="relaciones" aria-labelledby="relaciones-titulo" data-testid="seccion-relaciones"><div class="oc-card">' +
  '<h2 id="relaciones-titulo">Relaciones</h2>' +
  DISPERSION_BLOQUE +
  '<div class="oc-hueco" id="relaciones-calor"><!--relaciones-calor--></div>' +
  '<div class="oc-hueco" id="relaciones-ocupados"><!--relaciones-ocupados--></div>' +
  '</div></section>';

/** La sección común y el script de la dispersión (el mismo de la página «Relaciones»), que la crea carga al crearla. */
export const SECCION_RELACIONES = { marco: RELACIONES_MARCO, script: DISPERSION_SCRIPT_PATH.slice(1) };

/** Bloque de los ocupados por sector: título, descripción y, donde dice `<!--cuerpo-->`, los datos o el aviso. */
export const AREAS_MARCO =
  '<div class="oc-hueco" data-testid="vista-areas-sector"><div class="oc-bloque" data-testid="relaciones-ocupados"><div class="oc-bloque" data-testid="grafico-trimestres"><h3>Ocupados por sector</h3>' +
  '<p class="oc-sub">Ocupados por sector (agricultura, industria, construcción y servicios), España, por trimestre, en miles de personas o como % del total.</p>' +
  '<!--cuerpo--></div></div></div>';

const NOMBRES = SECTORES.map((s) => s.nombre);

/** Cargador de la consulta: la función `cargarOcupados` del propio script. */
export const AREAS_LOADER = 'cargarOcupados';

/** Arranque: los textos van como literales JSON; con su propio cargador. */
export const AREAS_BOOT = `montarAreas(document,${JSON.stringify({ estilo: AREAS_STYLE, marco: AREAS_MARCO, nombres: NOMBRES, seccion: SECCION_RELACIONES, territorios: TERRITORIOS })},${JSON.stringify(OCUPADOS_PATH.slice(1))},${AREAS_LOADER},window);`;

/** Script de la sección (/relaciones-areas.js). */
export const AREAS_SCRIPT = scriptOf(AREAS_FUNCTIONS, AREAS_BOOT);

/** Etiqueta que carga la sección cuando la portada no lleva el script de exploración (que ya la carga). */
export const AREAS_TAG = `<script src="${AREAS_PATH.slice(1)}" defer></script>`;

/** Portada servida → portada con la sección «Relaciones»: sin el script de exploración (sin datos de salarios) se añade su script antes de </body>. */
export function conAreas(html: string): string {
  return html.includes(EXPLORE_TAG) ? html : html.replace('</body>', () => `${AREAS_TAG}</body>`);
}
