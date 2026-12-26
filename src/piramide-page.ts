import { PIRAMIDE_INTERACT_FUNCTIONS } from './piramide-interact.js';
import { PIRAMIDE_FUNCTIONS, PIRAMIDE_LOADER } from './piramide-view.js';
import { PIRAMIDE_PATH } from './piramide.js';
import { scriptOf } from './relaciones-view.js';

/** Ruta del script de la pirámide (lo cargan «Relaciones» y la portada). */
export const PIRAMIDE_SCRIPT_PATH = '/relaciones-piramide.js';

/**
 * Hoja de la pirámide: solo tokens del sistema (los que añade se declaran en su :root). Cada fila es una rejilla de tres
 * columnas, la mitad de hombres, la etiqueta de edad y la mitad de mujeres, y las barras nacen en el eje central con un
 * ancho en % de su mitad: la pirámide siempre ocupa el ancho de su caja, sin scroll horizontal.
 */
export const PIRAMIDE_STYLE =
  '<style>:root{--pir-etiqueta:3.25rem;--pir-fila:1.5rem;--pir-font:var(--font-size-base);--pir-contorno:2px;--pir-barra:var(--color-accent)}' +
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
  '.pir-fuente{margin:var(--space-0);color:var(--color-text-muted);font-size:var(--pir-font)}.pir-bloque{min-width:0}.pir-conclusion{margin:var(--space-4) var(--space-0);max-width:65ch;font-weight:700;color:var(--color-text)}.pir-tabla-caja{margin-top:var(--space-4);max-width:100%;overflow-x:auto}.pir-tabla{width:100%;border-collapse:collapse;font-size:var(--pir-font);font-variant-numeric:tabular-nums}.pir-tabla caption{text-align:left;color:var(--color-text-muted);padding-bottom:var(--space-2)}.pir-tabla th,.pir-tabla td{padding:var(--space-1) var(--space-2);border-bottom:1px solid var(--color-border);text-align:right}.pir-tabla th:first-child{text-align:left}.pir-tabla thead th{font-weight:700;vertical-align:bottom}.pir-aviso{max-width:65ch}</style>';

/** Hueco de la página «Relaciones» donde el script pone la pirámide. */
export const PIRAMIDE_HUECO = '<div class="oc-hueco" id="relaciones-piramide"></div>';

/** Etiqueta del script (ruta relativa a la página). */
export const PIRAMIDE_TAG = `<script src="${PIRAMIDE_SCRIPT_PATH.slice(1)}" defer></script>`;

/** Hoja de la interacción: foco visible, fila resaltada y recuadro de valores (siempre dentro de la caja de la pirámide). */
export const PIRAMIDE_INTERACT_STYLE =
  '<style>.pir{position:relative}.pir:focus-visible{outline:3px solid var(--color-accent);outline-offset:var(--space-1)}' +
  '.pir-fila.pir-activo{background:var(--color-surface);outline:2px solid var(--color-accent);outline-offset:-2px}' +
  '.pir-valores{position:absolute;left:50%;transform:translateX(-50%);z-index:3;box-sizing:border-box;width:min(20rem,100%);pointer-events:none;background:var(--color-surface);color:var(--color-text);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding:var(--space-3);font-size:var(--pir-font)}' +
  '.pir-valores-lista{margin:var(--space-2) var(--space-0) var(--space-0);padding:var(--space-0)}.pir-valor{display:flex;justify-content:space-between;gap:var(--space-3);padding-block:var(--space-1)}.pir-cifra{font-weight:700;font-variant-numeric:tabular-nums}</style>';

const BOOT =
  `montarPiramide(document,${JSON.stringify({ estilo: PIRAMIDE_STYLE, url: PIRAMIDE_PATH.slice(1) })},${PIRAMIDE_LOADER},window);` +
  `pirInteractuar(document,window,${JSON.stringify(PIRAMIDE_INTERACT_STYLE)});`;

/** Script de la pirámide (/piramide.js). */
export const PIRAMIDE_SCRIPT = scriptOf([...PIRAMIDE_FUNCTIONS, ...PIRAMIDE_INTERACT_FUNCTIONS], BOOT);
