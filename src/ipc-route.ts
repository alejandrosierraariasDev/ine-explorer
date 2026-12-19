import type http from 'node:http';
import { createCache, DEFAULT_TTL_MS, type Cache } from './cache.js';
import { dayOf, downloadIpc } from './ipc-data.js';
import { DOWNLOAD_DEADLINE_MS, estadoOf, fail, succeed, withDeadline, type IpcState } from './ipc-state.js';
import type { McpOptions } from './mcp.js';
import { DATA_README_PATH } from './fonts.js';

export const DATA_PATH = '/data/ipc-variacion-anual.json';
export const STATE_HEADER = 'x-ipc-estado';

export type DataCache = Cache<IpcState> & { store: { last?: IpcState } };

export function createDataCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number): DataCache {
  return { ...createCache<IpcState>(ttlMs, clock), store: {} };
}

/**
 * Descarga el IPC: si sale bien (y con el formato esperado) sustituye lo publicado; si falla (error, plazo o
 * formato) conserva lo anterior y lo marca. Sin datos anteriores, el fallo se propaga.
 */
export async function refresh(opts: McpOptions, store: DataCache['store'], now: Date, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<{ value: IpcState; cacheable: boolean }> {
  try {
    const records = await withDeadline(downloadIpc(opts, now), deadlineMs);
    store.last = succeed(store.last, records, dayOf(now));
    return { value: store.last, cacheable: true };
  } catch (e) {
    if (store.last === undefined) throw e;
    console.error('ipc-data', e);
    return { value: fail(store.last), cacheable: false };
  }
}

/** Fichero propio de datos del IPC; si el INE falla se sirven los últimos datos buenos con su estado (nunca datos inventados). */
export async function serveData(opts: McpOptions, cache: DataCache, res: http.ServerResponse): Promise<void> {
  try {
    const state = await cache.get(() => refresh(opts, cache.store, new Date()));
    const body = JSON.stringify(state.records, null, 2);
    res
      .writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        link: `<${DATA_README_PATH}>; rel="describedby"`,
        [STATE_HEADER]: JSON.stringify(estadoOf(state)),
        'content-length': Buffer.byteLength(body),
      })
      .end(body);
  } catch (e) {
    console.error('ipc-data', e);
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Datos no disponibles');
  }
}
