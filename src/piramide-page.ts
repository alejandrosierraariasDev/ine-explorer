import { PIRAMIDE_FUNCTIONS, PIRAMIDE_LOADER } from './piramide-view.js';
import { TERRITORIOS } from './ocupados.js';
import { PIRAMIDE_PATH } from './piramide.js';
import { scriptOf } from './relaciones-view.js';
import { EXPLORE_TAG } from './render.js';

/** Ruta del script de la pirámide (lo cargan «Relaciones» y la portada). */
export const PIRAMIDE_SCRIPT_PATH = '/relaciones-piramide.js';

/**
 * Hoja de la pirámide: solo tokens del sistema (los que añade se declaran en su :root). Cada fila es una rejilla de tres
 * columnas, la mitad de hombres, la etiqueta de edad y la mitad de mujeres, y las barras nacen en el eje central con un
 * ancho en % de su mitad: la pirámide siempre ocupa el ancho de su caja, sin scroll horizontal.
 */
export const PIRAMIDE_STYLE =
  '<style>:root{--pir-etiqueta:3.25rem;--pir-fila:1.5rem;--pir-font:var(--font-size-base);--pir-contorno:2px;--pir-barra:var(--color-accent);--pir-anim:300ms}' +
  '.pir{display:grid;gap:var(--space-0);min-width:0;font-size:var(--pir-font);font-variant-numeric:tabular-nums}' +
  '.pir-lados,.pir-fila{display:grid;grid-template-columns:minmax(0,1fr) var(--pir-etiqueta) minmax(0,1fr);align-items:stretch;min-width:0}' +
  '.pir-lados{font-weight:700;color:var(--color-text);padding-bottom:var(--space-2)}.pir-lados .pir-izq{text-align:right;padding-right:var(--space-2)}.pir-lados .pir-der{text-align:left;padding-left:var(--space-2)}' +
  '.pir-fila{height:var(--pir-fila)}.pir-lado{position:relative;min-width:0}' +
  '.pir-edad{display:flex;align-items:center;justify-content:center;color:var(--color-text-muted);white-space:nowrap}' +
  '.pir-barra,.pir-contorno{position:absolute;top:2px;bottom:2px;box-sizing:border-box;display:block}' +
  '.pir-barra{background:var(--pir-barra)}.pir-contorno{z-index:1;background:transparent;border:var(--pir-contorno) solid var(--color-text)}' +
  '.pir-izq .pir-barra,.pir-izq .pir-contorno{right:0}.pir-der .pir-barra,.pir-der .pir-contorno{left:0}' +
  '.pir-leyenda{display:flex;flex-wrap:wrap;gap:var(--space-2) var(--space-4);justify-content:center;list-style:none;margin:var(--space-0);padding:var(--space-4) var(--space-0) var(--space-0);font-size:var(--pir-font);color:var(--color-text)}' +
  '.pir-entrada{display:flex;align-items:center;gap:var(--space-2)}' +
  '.pir-marca{display:inline-block;box-sizing:border-box;width:var(--space-4);height:var(--space-3);flex:none}.pir-marca-barra{background:var(--pir-barra)}.pir-marca-contorno{background:transparent;border:var(--pir-contorno) solid var(--color-text)}' +
  '.pir-detalle{min-height:7rem;margin-bottom:var(--space-2);padding:var(--space-2);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);background:var(--color-surface);max-width:100%}.pir-detalle-grupo{margin:var(--space-0);font-weight:700}.pir-valores{list-style:none;margin:var(--space-0);padding:var(--space-0);display:grid;gap:var(--space-1)}.pir-fila{cursor:pointer;outline:none}.pir-fila[data-highlighted="true"]{background:var(--color-surface);box-shadow:inset 0 0 0 var(--border-width) var(--color-text)}.pir-fila:focus-visible{box-shadow:inset 0 0 0 3px var(--color-focus-chart)}' +
  '.pir-fuente{margin:var(--space-0);color:var(--color-text-muted);font-size:var(--pir-font)}.pir-bloque{min-width:0}.pir-conclusion{margin:var(--space-4) var(--space-0);max-width:65ch;font-weight:700;color:var(--color-text)}.pir-tabla-caja{margin-top:var(--space-4);max-width:100%;overflow-x:auto}.pir-tabla{width:100%;border-collapse:collapse;font-size:var(--pir-font);font-variant-numeric:tabular-nums}.pir-tabla caption{text-align:left;color:var(--color-text-muted);padding-bottom:var(--space-2)}.pir-tabla th,.pir-tabla td{padding:var(--space-1) var(--space-2);border-bottom:1px solid var(--color-border);text-align:right}.pir-tabla th:first-child{text-align:left}.pir-tabla thead th{font-weight:700;vertical-align:bottom}.pir-aviso{max-width:65ch}.pir-controles{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-3);margin-bottom:var(--space-4)}.pir-campo{display:grid;gap:var(--space-1);min-width:0;font-weight:700;color:var(--color-text)}.pir-select{min-width:0;max-width:100%;min-height:2.75rem;padding:var(--space-1) var(--space-2);font:inherit;font-weight:400;color:var(--color-text);background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}.pir-select:focus-visible{outline:3px solid var(--color-focus-chart);outline-offset:2px}:root{--pir-tabla-font:var(--font-size-base)}[data-testid="population-pyramid"]{display:flex;flex-direction:column;min-width:0}.pir-detalle{order:1;margin-top:var(--space-4)}.pir-detalle:empty{min-height:0;margin:var(--space-0);padding:var(--space-0);border:0}.pir-tabla{font-size:var(--pir-tabla-font)}.pir-tabla th,.pir-tabla td{white-space:nowrap;overflow-wrap:normal;padding-inline:var(--space-1)}.pir-tabla thead th{white-space:normal;min-width:4.5em}.pir-tabla tbody th,.pir-tabla thead th:first-child{position:sticky;left:0;z-index:1;min-width:0;background:var(--color-table-head)}@media (min-width:640px){.pir-tabla{font-size:var(--pir-font)}.pir-tabla th,.pir-tabla td{padding-inline:var(--space-2)}}@media (min-width:640px){.pir-controles{grid-template-columns:repeat(3,minmax(0,1fr))}}@media (prefers-reduced-motion:no-preference){.pir-barra,.pir-contorno{transition:width var(--pir-anim) ease-out}}</style>';

/** Mientras el script no pone la pirámide (o su aviso): el título del bloque y el estado de carga, visibles desde el primer pintado. */
export const PIRAMIDE_CARGANDO =
  '<div class="pir-cargando" data-testid="piramide-cargando" role="status"><h3>Población por sexo y edad</h3><p class="pir-cargando-texto">Cargando los datos de población…</p></div>';

/**
 * Reglas del estado de carga, en la hoja de la página (el script pone la suya al llegar): solo tokens. En cuanto el hueco tiene el
 * bloque de la pirámide o su aviso, el estado de carga deja de verse.
 */
export const PIRAMIDE_CARGANDO_STYLE =
  '.pir-cargando{min-width:0;padding-block:var(--space-4)}.pir-cargando-texto{margin:var(--space-0);color:var(--color-text-muted)}' +
  '#relaciones-piramide:has([data-testid="piramide-bloque"])>.pir-cargando{display:none}' +
  '#relaciones-piramide:has([data-testid="data-warning"])>.pir-cargando{display:none}';

/** Hueco de la página «Relaciones» donde el script pone la pirámide, con su estado de carga. */
export const PIRAMIDE_HUECO = `<div class="oc-hueco" id="relaciones-piramide">${PIRAMIDE_CARGANDO}</div>`;

/** Etiqueta del script (ruta relativa a la página). */
export const PIRAMIDE_TAG = `<script src="${PIRAMIDE_SCRIPT_PATH.slice(1)}" defer></script>`;

/**
 * Portada servida → portada con la pirámide en su sección «Relaciones»: si la portada no lleva el script de exploración
 * (que ya la carga), se añade su etiqueta antes de </body>, como hacen la cuadrícula de calor y los ocupados por sector.
 */
export function conPiramide(html: string): string {
  return html.includes(EXPLORE_TAG) ? html : html.replace('</body>', () => `${PIRAMIDE_TAG}</body>`);
}

/** Arranque del script: monta la pirámide con sus piezas (en la web estática, con sus ficheros fijos). */
export const bootPiramide = (fijos: boolean): string =>
  `montarPiramide(document,${JSON.stringify({ estilo: PIRAMIDE_STYLE, url: PIRAMIDE_PATH.slice(1), territorios: TERRITORIOS, ...(fijos ? { fijos } : {}) })},${PIRAMIDE_LOADER},window);`;

/** Script de la pirámide (/piramide.js) que sirve la app: pide la consulta «piramide» con sus parámetros. */
export const PIRAMIDE_SCRIPT = scriptOf(PIRAMIDE_FUNCTIONS, bootPiramide(false));

/** El mismo script en la web estática: pide los ficheros fijos de cada territorio y par de años. */
export const PIRAMIDE_SCRIPT_ESTATICO = scriptOf(PIRAMIDE_FUNCTIONS, bootPiramide(true));
