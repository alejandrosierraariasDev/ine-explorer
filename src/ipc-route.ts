import type http from 'node:http';
import { createCache, DEFAULT_TTL_MS, type Cache } from './cache.js';
import { downloadIpc } from './ipc-data.js';
import type { McpOptions } from './mcp.js';
import { DATA_README_PATH } from './fonts.js';

export const DATA_PATH = '/data/ipc-variacion-anual.json';

export type DataCache = Cache<string>;

export function createDataCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number): DataCache {
  return createCache<string>(ttlMs, clock);
}

/** Fichero propio de datos del IPC, descargado del INE y cacheado; si el INE falla, 503 (nunca datos inventados). */
export async function serveData(opts: McpOptions, cache: DataCache, res: http.ServerResponse): Promise<void> {
  try {
    const body = await cache.get(async () => ({ value: JSON.stringify(await downloadIpc(opts), null, 2), cacheable: true }));
    res
      .writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', link: `<${DATA_README_PATH}>; rel="describedby"`, 'content-length': Buffer.byteLength(body) })
      .end(body);
  } catch (e) {
    console.error('ipc-data', e);
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Datos no disponibles');
  }
}
