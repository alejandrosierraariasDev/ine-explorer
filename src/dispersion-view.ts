import { cruceAnioPath, CRUCE_PERIODOS_PATH, CRUCE_RENTA_PARO_PATH } from './cruce.js';
import { activarPuntos, celdaPunto, cruceDatos, decimal, dispersion, ejesDispersion, escalas, eurosText, frame, isTerritorio, n1, niceStep, posicionTip, puntosDispersion, puntoSlug, recorteSemiplano, puntoTitulo, territorioDe, tickText, ticksIn, yTicks } from './chart.js';
import { animarPuntos, aniosDe, cargarConReintentos, conectarAnio, desplazamiento, dmy, leerEstado, montarDispersion, notaDispersion, opcionesAnio, pintarDispersion, posiciones, prepararAnio, puntosDe, scriptOf } from './relaciones-view.js';

/**
 * Script del gráfico de dispersión de «Relaciones» (renta neta media por persona frente a tasa de paro): se monta con el
 * componente de dispersión del sistema de gráficos (src/chart.ts), cuyas funciones publica tal cual, sin copias; la
 * página solo añade la nota y el montaje (src/relaciones-view.ts). Sus datos salen solo de la respuesta de «cruce» del
 * fichero propio (CRUCE_RENTA_PARO_PATH).
 */

/** Ruta (relativa a la página) de la respuesta de «cruce» de renta y paro del último año común. */
export const DISPERSION_URL = CRUCE_RENTA_PARO_PATH.slice(1);

/** Funciones del gráfico de dispersión, en orden: el componente del sistema de gráficos y su nota y montaje en la página. */
export const DISPERSION_FUNCTIONS = [isTerritorio, cruceDatos, puntoSlug, puntoTitulo, escalas, ejesDispersion, recorteSemiplano, celdaPunto, puntosDispersion, dispersion, territorioDe, posicionTip, activarPuntos, notaDispersion, cargarConReintentos, puntosDe, posiciones, desplazamiento, animarPuntos, opcionesAnio, aniosDe, pintarDispersion, conectarAnio, prepararAnio, montarDispersion];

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

/** Lee el fichero de «cruce» (ruta relativa a la página) y guarda el estado de su descarga; un no-2xx es un error. */
export const LOADER_CRUCE = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);window.cruceEstado=r.headers.get('x-cruce-estado');return r.json()})}";

/** Script de la dispersión (/relaciones-dispersion.js): las funciones del sistema, las propias y su arranque. */
export const DISPERSION_SCRIPT = scriptOf([...SISTEMA_FUNCTIONS, ...DISPERSION_FUNCTIONS], `montarDispersion(document,${LOADER_CRUCE},window,${JSON.stringify(DISPERSION_URL)},${JSON.stringify(DISPERSION_RUTAS)});`);
