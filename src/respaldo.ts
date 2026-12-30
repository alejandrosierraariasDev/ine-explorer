/**
 * Respaldo de una consulta del INE mientras la descarga tarda (pirámide y ocupados por sector): los últimos datos buenos
 * o, si aún no hay, el dato de partida (las respuestas grabadas), siempre marcado como no actualizado.
 */

/** Lo publicado de una consulta: los últimos datos buenos y si la última actualización falló. */
export interface Estado<D> {
  data: D;
  fallo: boolean;
}

/** Lo guardado de una consulta: los últimos datos buenos y, si se da, el dato de partida. */
export interface Guardado<D> {
  last?: Estado<D>;
  seed?: () => Promise<D>;
  /** Lo más que espera una visita a la descarga si hay respaldo (por defecto, ESPERA_MS). */
  esperaMs?: number;
}

/** Lo más que espera una visita a la descarga si ya hay algo que enseñar. */
export const ESPERA_MS = 1500;

/** Sin datos buenos anteriores: el dato de partida, marcado como no actualizado; lanza `e` si no hay dato de partida. */
export async function dePartida<D>(store: Guardado<D>, e: unknown): Promise<Estado<D>> {
  if (store.seed === undefined) throw e;
  return { data: await store.seed(), fallo: true };
}

/** Lo que se enseña si la descarga tarda: los últimos datos buenos o, si aún no hay, el dato de partida marcado; undefined si no hay nada. */
export function respaldoDe<D>(store: Guardado<D>): (() => Promise<Estado<D>>) | undefined {
  const { last, seed } = store;
  if (last !== undefined) return () => Promise.resolve(last);
  if (seed === undefined) return undefined;
  return async () => ({ data: await seed(), fallo: true });
}

/** La descarga o, si tarda más de `esperaMs` y hay respaldo, el respaldo (la descarga sigue y llena la caché). */
export async function sinEsperar<T>(descarga: Promise<T>, respaldo: (() => Promise<T>) | undefined, esperaMs: number): Promise<T> {
  if (respaldo === undefined) return descarga;
  let timer: NodeJS.Timeout | undefined;
  const tarde = new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      void respaldo().then(resolve, reject);
    }, esperaMs);
  });
  try {
    return await Promise.race([descarga, tarde]);
  } finally {
    clearTimeout(timer);
  }
}
