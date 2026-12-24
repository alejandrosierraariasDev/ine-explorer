import type http from 'node:http';
import { createCache, DEFAULT_TTL_MS, type Cache } from './cache.js';
import { STATE_HEADER } from './ipc-route.js';
import { DOWNLOAD_DEADLINE_MS, withDeadline } from './ipc-state.js';
import type { McpOptions } from './mcp.js';
import type { Ocupados } from './ocupados.js';
import { downloadOcupados } from './ocupados-data.js';

/** Lo publicado de «ocupados-sector»: los últimos datos buenos y si la última actualización falló. */
export interface OcupadosState {
  data: Ocupados;
  fallo: boolean;
}

export type OcupadosCache = Cache<OcupadosState> & { store: { last?: OcupadosState } };

export function createOcupadosCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number): OcupadosCache {
  return { ...createCache<OcupadosState>(ttlMs, clock), store: {} };
}

/**
 * Descarga los ocupados por sector: si sale bien sustituye lo publicado; si falla conserva los últimos datos buenos y
 * los marca. Sin datos anteriores, el fallo se propaga (nunca se inventan datos).
 */
export async function refreshOcupados(opts: McpOptions, store: OcupadosCache['store'], now: Date, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<{ value: OcupadosState; cacheable: boolean }> {
  try {
    store.last = { data: await withDeadline(downloadOcupados(opts, now), deadlineMs), fallo: false };
    return { value: store.last, cacheable: true };
  } catch (e) {
    if (store.last === undefined) throw e;
    console.error('ocupados-data', e);
    store.last = { ...store.last, fallo: true };
    return { value: store.last, cacheable: false };
  }
}

/** Estado que viaja con los datos (misma cabecera que la serie del IPC: lo lee el navegador para los avisos). */
export function estadoHeader(s: OcupadosState): string {
  return JSON.stringify({ ultima_descarga: s.data.fecha_descarga, fallo: s.fallo, cambios: [] });
}

/** Consulta «ocupados-sector» (GET): los datos con su estado; 503 si el INE falla y no hay datos anteriores. */
export async function serveOcupados(opts: McpOptions, cache: OcupadosCache, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  try {
    const state = await cache.get(() => refreshOcupados(opts, cache.store, new Date(), deadlineMs));
    const body = JSON.stringify(state.data, null, 2);
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', [STATE_HEADER]: estadoHeader(state), 'content-length': Buffer.byteLength(body) }).end(body);
  } catch (e) {
    console.error('ocupados-data', e);
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Datos no disponibles');
  }
}

