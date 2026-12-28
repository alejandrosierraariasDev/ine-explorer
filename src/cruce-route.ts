import type http from 'node:http';
import { createCache, DEFAULT_TTL_MS, type Cache, type Loaded } from './cache.js';
import { cruceOf, parDePath, type ParPath, parRespuesta, cruceRentaParo, cruceRentaParoAnio, periodosRentaParo, PARO, RENTA, type CruceSource } from './cruce.js';
import { CRUCE_SOURCE } from './cruce-snapshot.js';
import { dayOf } from './ipc-data.js';
import { DOWNLOAD_DEADLINE_MS, PLAZO_INE, withDeadline } from './ipc-state.js';
import type { McpOptions } from './mcp.js';
import { downloadRentaParo, downloadRentaParoParcial } from './renta-paro-data.js';

/** Estado de la última descarga de renta y paro que viaja con cada respuesta (JSON solo ASCII). */
export const CRUCE_STATE_HEADER = 'x-cruce-estado';

/** Renta y paro publicados: los de la última descarga correcta, su día y si la última actualización falló. */
export interface CruceState {
  source: CruceSource;
  /** Día (AAAA-MM-DD) de la última descarga correcta. */
  fecha: string;
  fallo: boolean;
}

/** Descarga de renta y paro de una caché: la completa (19 territorios) o la parcial de los pares del Explorador. */
export type DescargaCruce = (opts: McpOptions, now: Date) => Promise<CruceSource>;

export interface CruceStore {
  last?: CruceState;
  /** Descarga propia de esta caché; sin ella, la completa. */
  download?: DescargaCruce;
  /** Renta y paro de partida (las respuestas grabadas del MCP real) si el INE no los da y no hay otros guardados. */
  seed?: () => Promise<CruceSource>;
  /** ¿Falló la última descarga porque el INE no respondió a tiempo? Entonces no se pide otra al mismo INE en esa visita. */
  sinRespuesta?: boolean;
}

/** Caché de renta y paro; `par`, la de los pares del Explorador (descarga parcial) a la que recurrir si la completa falla. */
export type CruceCache = Cache<CruceState> & { store: CruceStore; par?: CruceCache };

export function createCruceCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number, download?: DescargaCruce, seed?: CruceStore['seed']): CruceCache {
  const store: CruceStore = download === undefined ? {} : { download };
  if (seed !== undefined) store.seed = seed;
  return { ...createCache<CruceState>(ttlMs, clock), store };
}

/** Caché de los pares del Explorador: la descarga parcial, que no exige los 19 territorios. */
export function createCruceParCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number): CruceCache {
  return createCruceCache(ttlMs, clock, downloadRentaParoParcial);
}

/** ¿Es el error un plazo vencido: el de la descarga entera o el de una petición al MCP (`AbortSignal.timeout`)? */
export function esPlazo(e: unknown): boolean {
  const { name, message } = (e ?? {}) as { name?: unknown; message?: unknown };
  return name === 'TimeoutError' || message === PLAZO_INE;
}

/**
 * Descarga la renta y el paro: si sale bien sustituye lo publicado; si falla (error, plazo o formato) conserva lo
 * anterior marcado con `fallo` y no se cachea. Sin datos anteriores, el fallo se propaga.
 */
export async function refreshCruce(opts: McpOptions, store: CruceStore, now: Date, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<Loaded<CruceState>> {
  try {
    const source = await withDeadline((store.download ?? downloadRentaParo)(opts, now), deadlineMs);
    store.last = { source, fecha: dayOf(now), fallo: false };
    store.sinRespuesta = false;
    return { value: store.last, cacheable: true };
  } catch (e) {
    store.sinRespuesta = esPlazo(e);
    if (store.last === undefined) throw e;
    console.error('renta-paro', e);
    store.last = { ...store.last, fallo: true };
    return { value: store.last, cacheable: false };
  }
}

export function estadoCruce(s: CruceState): { ultima_descarga: string; fallo: boolean } {
  return { ultima_descarga: s.fecha, fallo: s.fallo };
}

/** ¿Pide la consulta algún indicador de la capa de datos (renta o paro)? */
export function needsRentaParo(query: string | undefined): boolean {
  const params = new URLSearchParams(query);
  return [params.get('indicador_a'), params.get('indicador_b')].some((k) => k === RENTA || k === PARO);
}

/** Fuente de «cruce»: los datos publicados junto a la web más la renta y el paro descargados. */
export function combinedSource(state: CruceState, base: CruceSource = CRUCE_SOURCE): CruceSource {
  return { fecha_descarga: state.source.fecha_descarga, indicadores: { ...base.indicadores, ...state.source.indicadores } };
}

type Reply = { ok: true; value: unknown } | { ok: false; status: number; error: string };

function reply(res: http.ServerResponse, r: Reply, headers: Record<string, string> = {}): void {
  const body = r.ok ? JSON.stringify(r.value, null, 2) : JSON.stringify({ error: r.error });
  res.writeHead(r.ok ? 200 : r.status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers, 'content-length': Buffer.byteLength(body) }).end(body);
}

function unavailable(res: http.ServerResponse): void {
  res.writeHead(503, { 'content-type': 'text/plain' }).end('Datos no disponibles');
}

/** Estado de una caché de renta y paro (descargando si ha caducado); `undefined` si no hay datos que servir. */
async function stateOf(opts: McpOptions, cache: CruceCache, deadlineMs: number): Promise<CruceState | undefined> {
  try {
    return await cache.get(() => refreshCruce(opts, cache.store, new Date(), deadlineMs));
  } catch (e) {
    console.error('renta-paro', e);
    return undefined;
  }
}

/**
 * Renta y paro de partida de la caché, marcados como fallo de actualización (con su día de grabación); `undefined` si
 * no tiene o no se pueden leer. No se guardan: la siguiente visita vuelve a intentar el INE.
 */
export async function seedState(store: CruceStore): Promise<CruceState | undefined> {
  if (store.seed === undefined) return undefined;
  try {
    const source = await store.seed();
    return { source, fecha: source.fecha_descarga, fallo: true };
  } catch (e) {
    console.error('renta-paro grabada', e);
    return undefined;
  }
}

const replyState = (res: http.ServerResponse, state: CruceState, r: Reply): void => reply(res, r, { [CRUCE_STATE_HEADER]: JSON.stringify(estadoCruce(state)) });

/** Respuesta de la consulta o del fichero, con el estado de la descarga; sin datos que servir, 503. */
async function serveState(opts: McpOptions, cache: CruceCache, res: http.ServerResponse, answer: (s: CruceState) => Reply, deadlineMs: number): Promise<void> {
  const state = (await stateOf(opts, cache, deadlineMs)) ?? (await seedState(cache.store));
  if (state === undefined) return unavailable(res);
  replyState(res, state, answer(state));
}

/**
 * Fichero de renta y paro que es también el de su par en el Explorador: de la descarga completa (19 territorios) si
 * acaba de salir bien; si no, de la parcial de `cache.par` (los territorios y años con dato del INE actual; no se pide si
 * la completa falló porque el INE no respondió a tiempo, para no esperar dos plazos); si tampoco, lo
 * último bueno de la completa (con `fallo`); si tampoco, los de partida de la completa (con `fallo`); sin nada, 503.
 */
async function serveCompletoOPar(opts: McpOptions, cache: CruceCache, res: http.ServerResponse, answer: (s: CruceSource) => Reply, deadlineMs: number): Promise<void> {
  const state = await stateOf(opts, cache, deadlineMs);
  if (state !== undefined && !state.fallo) return replyState(res, state, answer(combinedSource(state)));
  const parcial = cache.par === undefined || cache.store.sinRespuesta === true ? undefined : await stateOf(opts, cache.par, deadlineMs);
  const elegido = parcial ?? state ?? (await seedState(cache.store));
  if (elegido === undefined) return unavailable(res);
  replyState(res, elegido, answer(combinedSource(elegido)));
}

/**
 * Consulta «cruce»: con renta o paro, de la capa de datos (caché, último dato bueno y estado; con `cache.par`, la descarga
 * parcial si la completa no sale bien, ver `serveCompletoOPar`); con los demás indicadores, de los datos publicados
 * junto a la web, como siempre.
 */
export async function serveCruce(opts: McpOptions, cache: CruceCache, query: string | undefined, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  if (!needsRentaParo(query)) return reply(res, cruceOf(CRUCE_SOURCE, query));
  return serveCompletoOPar(opts, cache, res, (src) => cruceOf(src, query), deadlineMs);
}

/** Fichero propio de renta y paro: la respuesta de «cruce» del último año que tienen las dos series. */
export function serveRentaParo(opts: McpOptions, cache: CruceCache, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  return serveState(opts, cache, res, (s) => cruceRentaParo(s.source), deadlineMs);
}

/**
 * Fichero propio con los años que tienen renta y paro (el selector de año de la dispersión y el par del Explorador):
 * de la descarga completa o, si no sale bien, de la parcial de `cache.par` (ver `serveCompletoOPar`).
 */
export function servePeriodos(opts: McpOptions, cache: CruceCache, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  return serveCompletoOPar(opts, cache, res, periodosRentaParo, deadlineMs);
}

/** Fichero propio de renta y paro de un año: la respuesta de «cruce» de `periodo`, de la misma caché (o de la parcial de `cache.par`, ver `serveCompletoOPar`). */
export function serveRentaParoAnio(opts: McpOptions, cache: CruceCache, periodo: string, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  return serveCompletoOPar(opts, cache, res, (src) => cruceRentaParoAnio(src, periodo), deadlineMs);
}

/** ¿Es renta o paro alguno de los dos indicadores del par? Entonces sus datos son los de la capa de datos. */
export function parConRentaParo(p: ParPath): boolean {
  return [p.a, p.b].some((k) => k === RENTA || k === PARO);
}

/**
 * Fichero propio de un par de indicadores (sus periodos o un año); 404 si la ruta no es de un par. Si el par incluye
 * renta o paro, sale de la capa de datos como los demás ficheros de renta y paro (ver `serveCompletoOPar`: la completa
 * ya calentada, la parcial de `cache.par`, lo último bueno o los datos de partida, con su estado); si no, de los datos
 * publicados junto a la web.
 */
export async function servePar(opts: McpOptions, cache: CruceCache, path: string, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  const p = parDePath(path);
  if (p === undefined) return reply(res, { ok: false, status: 404, error: 'Sin datos de ese periodo' });
  if (parConRentaParo(p)) return serveCompletoOPar(opts, cache, res, (src) => parRespuesta(src, p), deadlineMs);
  return reply(res, parRespuesta(CRUCE_SOURCE, p));
}
