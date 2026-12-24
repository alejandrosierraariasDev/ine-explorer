import type http from 'node:http';
import { createCache, DEFAULT_TTL_MS, type Cache } from './cache.js';
import { dayOf, downloadIpc, type IpcRecord } from './ipc-data.js';
import { DOWNLOAD_DEADLINE_MS, estadoOf, fail, succeed, withDeadline, type IpcState } from './ipc-state.js';
import type { McpOptions } from './mcp.js';
import { DATA_README_PATH } from './fonts.js';
import { downloadParo, paroCompararOf } from './paro-data.js';
import { renderSerieDoc } from './serie-page.js';
import { rangeOf, serieOf } from './serie.js';

export const DATA_PATH = '/data/ipc-variacion-anual.json';
export const STATE_HEADER = 'x-ipc-estado';

/**
 * Lo publicado: `last` es el último estado (datos buenos y aviso). `manual` se activa con la primera descarga lanzada a
 * demanda (POST): desde entonces el fichero se sirve tal cual quedó, sin descargas perezosas que cambien su fecha.
 */
export interface DataStore {
  last?: IpcState;
  manual?: boolean;
}

export type DataCache = Cache<IpcState> & { store: DataStore };

export function createDataCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number): DataCache {
  return { ...createCache<IpcState>(ttlMs, clock), store: {} };
}

/** Descarga de unos datos del INE (por defecto, el IPC). */
export type Download = (opts: McpOptions, now: Date) => Promise<IpcRecord[]>;

/**
 * Descarga los datos (`download`, por defecto el IPC): si sale bien (y con el formato esperado) sustituye lo publicado; si falla (error, plazo o
 * formato) conserva lo anterior y lo marca. Sin datos anteriores, el fallo se propaga.
 */
export async function refresh(opts: McpOptions, store: DataCache['store'], now: Date, deadlineMs = DOWNLOAD_DEADLINE_MS, download: Download = downloadIpc): Promise<{ value: IpcState; cacheable: boolean }> {
  try {
    const records = await withDeadline(download(opts, now), deadlineMs);
    store.last = succeed(store.last, records, dayOf(now));
    return { value: store.last, cacheable: true };
  } catch (e) {
    if (store.last === undefined) throw e;
    console.error('ipc-data', e);
    store.last = fail(store.last);
    return { value: store.last, cacheable: false };
  }
}

/** Estado publicado: el fijado por una descarga a demanda o, si no hay, el de la caché (descargando si hace falta). */
async function currentState(opts: McpOptions, cache: DataCache, deadlineMs: number): Promise<IpcState> {
  const pinned = cache.store.manual === true ? cache.store.last : undefined;
  return pinned ?? (await cache.get(() => refresh(opts, cache.store, new Date(), deadlineMs)));
}

function unavailable(res: http.ServerResponse, e: unknown): void {
  console.error('ipc-data', e);
  res.writeHead(503, { 'content-type': 'text/plain' }).end('Datos no disponibles');
}

/** Respuesta JSON 200, sin caché del navegador, con el estado de la descarga (último dato bueno y avisos) en su cabecera. */
function sendState(res: http.ServerResponse, state: IpcState, body: string, extra: Record<string, string> = {}): void {
  res
    .writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extra,
      [STATE_HEADER]: JSON.stringify(estadoOf(state)),
      'content-length': Buffer.byteLength(body),
    })
    .end(body);
}

/** Fichero propio de datos del IPC; si el INE falla se sirven los últimos datos buenos con su estado (nunca datos inventados). */
export async function serveData(opts: McpOptions, cache: DataCache, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  try {
    const state = await currentState(opts, cache, deadlineMs);
    sendState(res, state, JSON.stringify(state.records, null, 2), { link: `<${DATA_README_PATH}>; rel="describedby"` });
  } catch (e) {
    unavailable(res, e);
  }
}

/**
 * Consulta «comparar territorios» de la tasa de paro por comunidad autónoma: la descarga del INE (EPA) pasa por la capa
 * de datos (caché propia, último dato bueno y avisos en la cabecera de estado); sin datos, 503.
 */
export async function serveParo(opts: McpOptions, cache: DataCache, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS, seed?: Seed): Promise<void> {
  try {
    const state = await paroState(opts, cache, deadlineMs, seed);
    sendState(res, state, JSON.stringify(paroCompararOf(state.records), null, 2));
  } catch (e) {
    unavailable(res, e);
  }
}

/** Último dato bueno de partida: el que se sirve (con su aviso de fallo) si el INE falla y no hay otro. */
export type Seed = () => Promise<IpcState>;

/**
 * Estado de la tasa de paro: el de la caché (descargando si hace falta); si la descarga falla sin datos anteriores y hay
 * un dato de partida (`seed`), ese, marcado como fallido. No se guarda: la siguiente visita vuelve a intentar el INE.
 */
export async function paroState(opts: McpOptions, cache: DataCache, deadlineMs: number, seed?: Seed): Promise<IpcState> {
  try {
    return await cache.get(() => refresh(opts, cache.store, new Date(), deadlineMs, downloadParo));
  } catch (e) {
    if (seed === undefined) throw e;
    console.error('paro-ccaa', e);
    return fail(await seed());
  }
}

/** Intentos del calentamiento de la tasa de paro antes de dejarlo para la primera visita. */
export const PARO_WARM_ATTEMPTS = 3;

/**
 * Calienta la consulta «comparar territorios» de la tasa de paro antes de dar la app por lista: la primera descarga de
 * la EPA contra un MCP recién arrancado recorre el catálogo de tablas del INE y puede agotar el plazo de una llamada,
 * así que se repite (hasta `attempts` veces, mientras `giveUp()` no diga lo contrario) hasta que queda en la caché.
 * Devuelve si lo consiguió; si no, lo vuelve a intentar la primera visita.
 */
export async function warmParo(opts: McpOptions, cache: DataCache, giveUp: () => boolean, deadlineMs = DOWNLOAD_DEADLINE_MS, attempts = PARO_WARM_ATTEMPTS): Promise<boolean> {
  for (let i = 0; i < attempts && !giveUp(); i++) {
    try {
      await cache.get(() => refresh(opts, cache.store, new Date(), deadlineMs, downloadParo));
      return true;
    } catch (e) {
      console.error('paro-ccaa', e);
    }
  }
  return false;
}

/** Qué se pide de «serie»: su documento (`doc`) o la respuesta, con el rango opcional en `query`. */
export interface SerieRequest {
  doc: boolean;
  query: string | undefined;
}

/** Respuesta de «serie» (IPC general, España) y su documento, con los mismos datos que el fichero propio. */
export async function serveSerie(opts: McpOptions, cache: DataCache, res: http.ServerResponse, req: SerieRequest, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  try {
    const state = await currentState(opts, cache, deadlineMs);
    const { desde, hasta } = rangeOf(req.query);
    const body = req.doc ? renderSerieDoc(state.records) : JSON.stringify(serieOf(state.records, desde, hasta), null, 2);
    const type = req.doc ? 'text/html' : 'application/json';
    const estado = req.doc ? {} : { [STATE_HEADER]: JSON.stringify(estadoOf(state)) };
    res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', ...estado, 'content-length': Buffer.byteLength(body) }).end(body);
  } catch (e) {
    unavailable(res, e);
  }
}

/** Tamaño máximo del cuerpo de `POST /api/ipc/actualizar`. */
export const BODY_LIMIT = 1024;
export const UPDATE_PATH = '/api/ipc/actualizar';

/** Cuerpo de la petición como texto; undefined si pasa de `limit` bytes. */
export function readBody(req: http.IncomingMessage, limit = BODY_LIMIT): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) resolve(undefined);
      else chunks.push(c);
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

/**
 * Fecha «actual» de la descarga: la del campo `fecha` (AAAA-MM-DD, a mediodía UTC) solo si `allowFakeDate`; si no, el
 * reloj. undefined = petición incorrecta (JSON inválido, o fecha mal formada con la bandera activa).
 */
export function nowOf(body: string, allowFakeDate: boolean, clock: () => Date = () => new Date()): Date | undefined {
  if (body.trim() === '') return clock();
  let fecha: unknown;
  try {
    fecha = (JSON.parse(body) as { fecha?: unknown } | null)?.fecha;
  } catch {
    return undefined;
  }
  if (!allowFakeDate || fecha === undefined) return clock();
  const d = new Date(`${fecha as string}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || dayOf(d) !== fecha ? undefined : d;
}

function json(res: http.ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(text) }).end(text);
}

/** Ajustes de la descarga del IPC: fecha simulada en `POST /api/ipc/actualizar` (solo pruebas) y plazo del INE. */
export interface DataConfig {
  allowFakeDate: boolean;
  deadlineMs: number;
}

/** `POST /api/ipc/actualizar`: lanza una descarga del INE y responde cuando ha terminado o fallado. */
export async function serveUpdate(opts: McpOptions, cache: DataCache, req: http.IncomingMessage, res: http.ServerResponse, { allowFakeDate, deadlineMs }: DataConfig): Promise<void> {
  const body = await readBody(req);
  if (body === undefined) return json(res, 413, { ok: false, error: 'Cuerpo demasiado grande' });
  const now = nowOf(body, allowFakeDate);
  if (now === undefined) return json(res, 400, { ok: false, error: 'Petición incorrecta' });
  try {
    const { value } = await refresh(opts, cache.store, now, deadlineMs);
    cache.store.manual = true;
    json(res, 200, { ok: !value.fallo, ...estadoOf(value) });
  } catch (e) {
    console.error('ipc-data', e);
    json(res, 503, { ok: false });
  }
}
