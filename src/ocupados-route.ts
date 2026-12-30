import type http from 'node:http';
import { createCache, DEFAULT_TTL_MS, type Cache } from './cache.js';
import { STATE_HEADER } from './ipc-route.js';
import { DOWNLOAD_DEADLINE_MS, withDeadline } from './ipc-state.js';
import type { McpOptions } from './mcp.js';
import { comunidadDe, type Ocupados } from './ocupados.js';
import { downloadOcupados, downloadOcupadosTerritorio } from './ocupados-data.js';
import { dePartida, ESPERA_MS, respaldoDe, sinEsperar, type Estado, type Guardado } from './respaldo.js';

/** Una comunidad autónoma: nombre, trozo de ruta y cómo la llama el INE. */
type Territorio = NonNullable<ReturnType<typeof comunidadDe>>;

/** Lo publicado de «ocupados-sector»: los últimos datos buenos y si la última actualización falló. */
export type OcupadosState = Estado<Ocupados>;

/** Descarga de los ocupados por sector de un territorio (por defecto, España). */
export type Descarga = (opts: McpOptions, now: Date) => Promise<Ocupados>;

/** Lo guardado: los últimos datos buenos y, si se da, el dato de partida (la muestra grabada del INE). */
export type OcupadosCache = Cache<OcupadosState> & { store: Guardado<Ocupados> };

export function createOcupadosCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number, seed?: () => Promise<Ocupados>): OcupadosCache {
  return { ...createCache<OcupadosState>(ttlMs, clock), store: { seed } };
}

/**
 * Descarga los ocupados por sector: si sale bien sustituye lo publicado; si falla conserva los últimos datos buenos (o,
 * si aún no hay, el dato de partida) y los marca. Sin nada de eso, el fallo se propaga (nunca se inventan datos).
 */
export async function refreshOcupados(opts: McpOptions, store: Guardado<Ocupados>, now: Date, deadlineMs = DOWNLOAD_DEADLINE_MS, download: Descarga = downloadOcupados): Promise<{ value: OcupadosState; cacheable: boolean }> {
  try {
    store.last = { data: await withDeadline(download(opts, now), deadlineMs), fallo: false };
    return { value: store.last, cacheable: true };
  } catch (e) {
    store.last = store.last === undefined ? await dePartida(store, e) : { ...store.last, fallo: true };
    console.error('ocupados-data', e);
    return { value: store.last, cacheable: false };
  }
}

/** Estado que viaja con los datos (misma cabecera que la serie del IPC: lo lee el navegador para los avisos). */
export function estadoHeader(s: OcupadosState): string {
  return JSON.stringify({ ultima_descarga: s.data.fecha_descarga, fallo: s.fallo, cambios: [] });
}

/**
 * Consulta «ocupados-sector» (GET): los datos con su estado; 503 si el INE falla y no hay nada que enseñar. Si el INE
 * tarda y ya hay respaldo (los últimos datos buenos o el dato de partida), lo sirve a los `esperaMs` de su caché.
 */
export async function serveOcupados(opts: McpOptions, cache: OcupadosCache, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS, download: Descarga = downloadOcupados): Promise<void> {
  try {
    const descarga = cache.get(() => refreshOcupados(opts, cache.store, new Date(), deadlineMs, download));
    const state = await sinEsperar(descarga, respaldoDe(cache.store), cache.store.esperaMs ?? ESPERA_MS);
    const body = JSON.stringify(state.data, null, 2);
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', [STATE_HEADER]: estadoHeader(state), 'content-length': Buffer.byteLength(body) }).end(body);
  } catch (e) {
    console.error('ocupados-data', e);
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Datos no disponibles');
  }
}


/** Cachés de los ocupados por sector de las comunidades autónomas, una por trozo de ruta, todas con la misma vigencia. */
export interface OcupadosTerritorios {
  ttlMs: number;
  clock: (() => number) | undefined;
  caches: Map<string, OcupadosCache>;
}

export function createOcupadosTerritorios(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number): OcupadosTerritorios {
  return { ttlMs, clock, caches: new Map() };
}

/** Caché de una comunidad: la ya creada o una nueva, en su primer uso. */
export function cacheDe(t: OcupadosTerritorios, slug: string): OcupadosCache {
  let cache = t.caches.get(slug);
  if (cache === undefined) {
    cache = createOcupadosCache(t.ttlMs, t.clock);
    t.caches.set(slug, cache);
  }
  return cache;
}

/** Comunidad autónoma de la consulta «ocupados-sector» pedida (sin la query); undefined si no es la de ninguna. */
export function comunidadDeUrl(url: string | undefined): Territorio | undefined {
  const m = /^\/data\/ocupados-sector\/([a-z-]+)\.json$/.exec(String(String(url).split('?')[0]));
  return m === null ? undefined : comunidadDe(String(m[1]));
}

/**
 * Consulta «ocupados-sector» de una comunidad autónoma (GET), descargada a demanda por la capa de datos con su propia
 * caché: los datos con su estado; 503 si el INE falla y no hay datos anteriores de esa comunidad.
 */
export async function serveOcupadosTerritorio(opts: McpOptions, t: OcupadosTerritorios, comunidad: Territorio, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  await serveOcupados(opts, cacheDe(t, comunidad.slug), res, deadlineMs, (o, now) => downloadOcupadosTerritorio(o, comunidad, now));
}
