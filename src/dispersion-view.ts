import { CRUCE_RENTA_PARO_PATH } from './cruce.js';
import {
  cruceDatos,
  decimal,
  dispersion,
  dmy,
  ejesDispersion,
  escalas,
  eurosText,
  frame,
  isTerritorio,
  leerEstado,
  montarDispersion,
  n1,
  niceStep,
  notaDispersion,
  puntosDispersion,
  puntoTitulo,
  scriptOf,
  tickText,
  ticksIn,
  yTicks,
} from './relaciones-view.js';

/**
 * Script del gráfico de dispersión de «Relaciones» (renta neta media por persona frente a tasa de paro): se monta solo
 * con el sistema de gráficos de la página (src/relaciones-view.ts), cuyas funciones publica tal cual, sin copias. Sus
 * datos salen solo de la respuesta de «cruce» del fichero propio (CRUCE_RENTA_PARO_PATH).
 */

/** Ruta (relativa a la página) de la respuesta de «cruce» de renta y paro del último año común. */
export const DISPERSION_URL = CRUCE_RENTA_PARO_PATH.slice(1);

/** Funciones propias del gráfico de dispersión, en orden. */
export const DISPERSION_FUNCTIONS = [isTerritorio, cruceDatos, puntoTitulo, escalas, ejesDispersion, puntosDispersion, dispersion, notaDispersion, montarDispersion];

/** Funciones del sistema de gráficos que usa (src/relaciones-view.ts): van en el script tal cual, sin copias. */
export const SISTEMA_FUNCTIONS = [n1, decimal, niceStep, ticksIn, yTicks, tickText, eurosText, frame, dmy, leerEstado];

/** Ruta del script de la dispersión. */
export const DISPERSION_SCRIPT_PATH = '/relaciones-dispersion.js';

/** Lee el fichero de «cruce» (ruta relativa a la página) y guarda el estado de su descarga; un no-2xx es un error. */
export const LOADER_CRUCE = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);window.cruceEstado=r.headers.get('x-cruce-estado');return r.json()})}";

/** Script de la dispersión (/relaciones-dispersion.js): las funciones del sistema, las propias y su arranque. */
export const DISPERSION_SCRIPT = scriptOf([...SISTEMA_FUNCTIONS, ...DISPERSION_FUNCTIONS], `montarDispersion(document,${LOADER_CRUCE},window,${JSON.stringify(DISPERSION_URL)});`);
