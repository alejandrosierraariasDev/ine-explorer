import { cruceAnioPath, CRUCE_PERIODOS_PATH, CRUCE_RENTA_PARO_PATH } from './cruce.js';
import { activarPuntos, celdaPunto, puntoMarcado, seleccionarPuntos, cruceDatos, decimal, dispersion, ejesDispersion, escalas, eurosText, frame, isTerritorio, n1, niceStep, posicionTip, puntosDispersion, puntoSlug, recorteSemiplano, puntoTitulo, territorioDe, tickText, ticksIn, yTicks } from './chart.js';
import { animarPuntos, aniosDe, cargarConReintentos, conclusionDispersion, conectarAnio, desplazamiento, dmy, leerEstado, montarDispersion, remarcadorDe, notaDispersion, opcionesAnio, paroText, pearson, pintarDispersion, posiciones, prepararAnio, puntosDe, scriptOf, tablaDispersion } from './relaciones-view.js';

/**
 * Script del gráfico de dispersión de «Relaciones» (renta neta media por persona frente a tasa de paro): se monta con el
 * componente de dispersión del sistema de gráficos (src/chart.ts), cuyas funciones publica tal cual, sin copias; la
 * página solo añade la nota y el montaje (src/relaciones-view.ts). Sus datos salen solo de la respuesta de «cruce» del
 * fichero propio (CRUCE_RENTA_PARO_PATH).
 */

/** Ruta (relativa a la página) de la respuesta de «cruce» de renta y paro del último año común. */
export const DISPERSION_URL = CRUCE_RENTA_PARO_PATH.slice(1);

/** Funciones del gráfico de dispersión, en orden: el componente del sistema de gráficos y su nota y montaje en la página. */
export const DISPERSION_FUNCTIONS = [isTerritorio, cruceDatos, puntoSlug, puntoTitulo, escalas, ejesDispersion, recorteSemiplano, celdaPunto, puntoMarcado, puntosDispersion, dispersion, territorioDe, posicionTip, activarPuntos, seleccionarPuntos, pearson, conclusionDispersion, paroText, tablaDispersion, notaDispersion, cargarConReintentos, puntosDe, posiciones, desplazamiento, animarPuntos, opcionesAnio, aniosDe, pintarDispersion, conectarAnio, prepararAnio, remarcadorDe, montarDispersion];

/** Piezas comunes del sistema de gráficos (src/chart.ts) y avisos de la página: van en el script tal cual, sin copias. */
export const SISTEMA_FUNCTIONS = [n1, decimal, niceStep, ticksIn, yTicks, tickText, eurosText, frame, dmy, leerEstado];

/**
 * Rutas (relativas a la página) de los años del selector y de la respuesta de «cruce» de renta y paro de cada año (el
 * año va entre `cruce` y `.json`). Son ficheros, no una consulta con parámetros: la app los sirve de su caché y el
 * build los escribe junto a la web publicada, así que el selector funciona igual en las dos.
 */
export const DISPERSION_RUTAS = {
  periodos: CRUCE_PERIODOS_PATH.slice(1),
  cruce: cruceAnioPath('').slice(1, -'.json'.length),
} as const;

/** Ruta del script de la dispersión. */
export const DISPERSION_SCRIPT_PATH = '/relaciones-dispersion.js';

/**
 * Lee un fichero (ruta relativa a la página); un no-2xx es un error. Solo una respuesta de «cruce» guarda el estado de su
 * descarga, y lo hace al tener ya el cuerpo, justo antes de entregarlo: el fichero de años se pide a la vez y no lo
 * toca, así que ninguna otra respuesta lo pisa antes de que la página lo copie.
 */
export const LOADER_CRUCE = `function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json().then(function(j){if(u!==${JSON.stringify(DISPERSION_RUTAS.periodos)})window.cruceEstado=r.headers.get('x-cruce-estado');return j})})}`;

/** Script de la dispersión (/relaciones-dispersion.js): las funciones del sistema, las propias y su arranque. */
export const DISPERSION_SCRIPT = scriptOf([...SISTEMA_FUNCTIONS, ...DISPERSION_FUNCTIONS], `montarDispersion(document,${LOADER_CRUCE},window,${JSON.stringify(DISPERSION_URL)},${JSON.stringify(DISPERSION_RUTAS)});`);

/** Enlaces de la fuente de la dispersión: las operaciones estadísticas del INE de cada variable. */
export const ECV_URL = 'https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&cid=1254736176807&menu=ultiDatos&idp=1254735976608';
export const EPA_URL = 'https://www.ine.es/dyngs/INEbase/operacion.htm?c=Estadistica_C&cid=1254736176918&menu=ultiDatos&idp=1254735976595';

/** Frase de conclusión de la dispersión: vacía hasta que el script la calcula con la respuesta de «cruce». */
export const DISPERSION_CONCLUSION = '<p class="rel-disp-conclusion" id="rel-conclusion" data-testid="relaciones-conclusion" aria-live="polite"></p>';

/** Territorio seleccionado: nombre, renta y paro; vacío hasta que se elige un punto. */
export const DISPERSION_SELECCION =
  '<dl class="rel-disp-sel" data-testid="scatter-selected" aria-live="polite"><dt>Territorio seleccionado</dt><dd id="rel-sel-nombre" data-testid="scatter-selected-name"></dd>' +
  '<dt>Renta neta media por persona</dt><dd id="rel-sel-renta" data-testid="scatter-selected-renta"></dd>' +
  '<dt>Tasa de paro (media anual)</dt><dd id="rel-sel-paro" data-testid="scatter-selected-paro"></dd></dl>';

/** Fuente de la dispersión: cita la ECV y la EPA del INE, con un enlace a cada operación. */
export const DISPERSION_FUENTE =
  '<p class="rel-disp-fuente" data-testid="relaciones-fuente">Fuente: INE. Renta neta media por persona: ' +
  `<a href="${ECV_URL}">Encuesta de Condiciones de Vida (ECV)</a>. Tasa de paro, media anual: <a href="${EPA_URL}">Encuesta de Población Activa (EPA)</a>.</p>`;

/** Tabla de datos de la dispersión, en su caja con desplazamiento propio: el script pone cabeceras y filas. */
export const DISPERSION_TABLA =
  '<div class="rel-disp-tabla" role="region" aria-label="Tabla de renta y paro por territorio" tabindex="0">' +
  '<table id="rel-tabla-disp" data-testid="relaciones-tabla"><caption>Renta y paro por territorio</caption></table></div>';

/**
 * Hoja de la frase, la fuente y la tabla de la dispersión (las dos páginas): solo tokens. La tabla se desplaza dentro de
 * su caja si no cabe, con la columna del territorio fija, y la página nunca se desborda.
 */
export const DISPERSION_DETALLE_STYLE =
  ':root{--disp-measure:65ch;--disp-col-min:8rem}' +
  '.rel-disp-conclusion{margin:var(--space-0);font-weight:700;line-height:1.3;max-width:var(--disp-measure);color:var(--color-text);overflow-wrap:anywhere}' +
  '.rel-disp-fuente{margin:var(--space-0);color:var(--color-text-muted);max-width:var(--disp-measure);overflow-wrap:anywhere}' +
  '.rel-disp-tabla{min-width:0;max-width:100%;overflow-x:auto;background:var(--color-surface);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md)}' +
  '.rel-disp-tabla table{width:100%;min-width:var(--space-0);border-collapse:collapse;font-variant-numeric:tabular-nums}' +
  '.rel-disp-tabla caption{text-align:left;font-weight:700;padding:var(--space-2) var(--space-3)}' +
  '.rel-disp-tabla th,.rel-disp-tabla td{padding:var(--space-2) var(--space-3);border-top:var(--border-width) solid var(--color-border);text-align:right;vertical-align:bottom}' +
  '.rel-disp-tabla thead th{background:var(--color-table-head);color:var(--color-text);font-weight:700;min-width:var(--disp-col-min)}.rel-disp-tabla td{white-space:nowrap}' +
  '.rel-disp-tabla th:first-child,.rel-disp-tabla td:first-child{text-align:left;position:sticky;left:var(--space-0);background:var(--color-surface)}' +
  '.rel-disp-tabla thead th:first-child{background:var(--color-table-head)}' +
  '.rel-disp-sel dd:empty::before{content:"—"/"";color:var(--color-text-muted)}';

/** Frase, gráfico (la figura que se le pasa), fuente y tabla de la dispersión, en este orden. */
export function dispersionDetalle(figura: string): string {
  return DISPERSION_CONCLUSION + figura + DISPERSION_SELECCION + DISPERSION_FUENTE + DISPERSION_TABLA;
}
