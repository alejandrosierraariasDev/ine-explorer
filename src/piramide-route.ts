import type http from 'node:http';
import { createCache, DEFAULT_TTL_MS, type Cache } from './cache.js';
import { STATE_HEADER } from './ipc-route.js';
import { DOWNLOAD_DEADLINE_MS, withDeadline } from './ipc-state.js';
import type { McpOptions } from './mcp.js';
import { downloadPiramide } from './piramide-data.js';
import type { Piramide } from './piramide.js';

/** Lo publicado de «piramide»: los últimos datos buenos y si la última actualización falló. */
export interface PiramideState {
  data: Piramide;
  fallo: boolean;
}

export type PiramideCache = Cache<PiramideState> & { store: { last?: PiramideState } };

export function createPiramideCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number): PiramideCache {
  return { ...createCache<PiramideState>(ttlMs, clock), store: {} };
}

/** Descarga la pirámide: si sale bien sustituye lo publicado; si falla conserva los últimos datos buenos y los marca. */
export async function refreshPiramide(opts: McpOptions, store: PiramideCache['store'], now: Date, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<{ value: PiramideState; cacheable: boolean }> {
  try {
    store.last = { data: await withDeadline(downloadPiramide(opts, now), deadlineMs), fallo: false };
    return { value: store.last, cacheable: true };
  } catch (e) {
    if (store.last === undefined) throw e;
    console.error('piramide-data', e);
    store.last = { ...store.last, fallo: true };
    return { value: store.last, cacheable: false };
  }
}

/** Estado que viaja con los datos (misma cabecera que la serie del IPC: lo lee el navegador para los avisos). */
export function estadoHeader(s: PiramideState): string {
  return JSON.stringify({ ultima_descarga: s.data.fecha_descarga, fallo: s.fallo, cambios: [] });
}

/** Consulta «piramide» (GET): los datos con su estado; 503 si el INE falla y no hay datos anteriores. */
export async function servePiramide(opts: McpOptions, cache: PiramideCache, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  try {
    const state = await cache.get(() => refreshPiramide(opts, cache.store, new Date(), deadlineMs));
    const body = JSON.stringify(state.data, null, 2);
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', [STATE_HEADER]: estadoHeader(state), 'content-length': Buffer.byteLength(body) }).end(body);
  } catch (e) {
    console.error('piramide-data', e);
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Datos no disponibles');
  }
}
