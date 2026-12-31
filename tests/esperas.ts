import { ocupadosGrabado } from '../src/ocupados-grabada.js';
import { createOcupadosCache, type OcupadosCache } from '../src/ocupados-route.js';
import { piramideGrabadaDe } from '../src/piramide-grabada.js';
import { createPiramideCache, type PiramideCache } from '../src/piramide-route.js';

/**
 * Espera y plazo holgados para las pruebas que no miden la espera de una visita al INE. Con el dato de partida, una visita
 * espera la descarga solo 1,5 s y después sirve la muestra grabada, mientras la descarga sigue. En una máquina de CI cargada,
 * el doble «sano» del INE tarda más que eso: la página recibe la muestra en lugar de sus datos, y la descarga, que sigue
 * abierta, se cuela en la prueba siguiente (sus llamadas al MCP cuentan en los espías de esa prueba). Ni la espera ni el
 * plazo son lo que se prueba en esas pruebas.
 */
export const ESPERA_HOLGADA_MS = 10_000;

/** Caché de los ocupados como la de la app (con su muestra grabada), pero la visita espera la descarga con holgura. */
export function ocupadosSinPrisa(): OcupadosCache {
  const cache = createOcupadosCache(undefined, undefined, ocupadosGrabado);
  cache.store.esperaMs = ESPERA_HOLGADA_MS;
  return cache;
}

/** Caché de la pirámide como la de la app (con su muestra grabada), pero la visita espera la descarga con holgura. */
export function piramideSinPrisa(): PiramideCache {
  const cache = createPiramideCache(undefined, undefined, () => piramideGrabadaDe('espana'));
  cache.store.esperaMs = ESPERA_HOLGADA_MS;
  return cache;
}
