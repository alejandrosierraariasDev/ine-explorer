import type { IpcRecord } from './ipc-data.js';

/** Un cambio entre la serie publicada y la última descarga correcta. */
export type Cambio = { tipo: 'nuevo'; periodo: string } | { tipo: 'revisado'; periodo: string; antes: number; ahora: number };

/** Lo que la web publica de la serie del IPC y lo que debe avisar junto al gráfico. */
export interface IpcState {
  records: IpcRecord[];
  /** Día (AAAA-MM-DD) de la última descarga correcta. */
  fecha: string;
  /** La última actualización falló: se siguen mostrando los datos anteriores. */
  fallo: boolean;
  cambios: Cambio[];
}

/** Plazo de la descarga del INE. */
export const DOWNLOAD_DEADLINE_MS = 30_000;

/** Plazo de la descarga: INE_TIMEOUT_SECONDS (número > 0, en segundos) o, si no, 30 s. */
export function deadlineOf(env: NodeJS.ProcessEnv): number {
  const s = Number(env.INE_TIMEOUT_SECONDS);
  return Number.isFinite(s) && s > 0 ? s * 1000 : DOWNLOAD_DEADLINE_MS;
}

/** Clave de un registro: su territorio y su periodo (el IPC solo tiene un territorio). */
const keyOf = (r: IpcRecord): string => `${r.territorio}|${r.periodo}`;

/** Periodos nuevos y valores revisados de `next` respecto de `prev`, en el orden de `next`. */
export function diff(prev: IpcRecord[], next: IpcRecord[]): Cambio[] {
  const before = new Map(prev.map((r) => [keyOf(r), r.valor]));
  return next.flatMap((r): Cambio[] => {
    const antes = before.get(keyOf(r));
    if (antes === undefined) return [{ tipo: 'nuevo', periodo: r.periodo }];
    return antes === r.valor ? [] : [{ tipo: 'revisado', periodo: r.periodo, antes, ahora: r.valor }];
  });
}

/** Primera descarga o descarga correcta: sustituye los datos y recalcula los cambios. */
export function succeed(prev: IpcState | undefined, records: IpcRecord[], fecha: string): IpcState {
  return { records, fecha, fallo: false, cambios: prev === undefined ? [] : diff(prev.records, records) };
}

/**
 * Descarga fallida: los datos y la fecha de la última descarga correcta no cambian. Un intento fallido también es una
 * actualización, así que los avisos de cambio anteriores dejan de verse.
 */
export function fail(prev: IpcState): IpcState {
  return { ...prev, fallo: true, cambios: [] };
}

/** Estado que viaja con el fichero de datos (cabecera `X-Ipc-Estado`, JSON solo ASCII). */
export function estadoOf(s: IpcState): { ultima_descarga: string; fallo: boolean; cambios: Cambio[] } {
  return { ultima_descarga: s.fecha, fallo: s.fallo, cambios: s.cambios };
}

/** Mensaje del error de `withDeadline` cuando vence el plazo. */
export const PLAZO_INE = 'El INE no responde a tiempo';

export function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(PLAZO_INE)), ms);
  });
  return Promise.race([p, limit]).finally(() => clearTimeout(timer));
}
