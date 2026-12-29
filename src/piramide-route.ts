import type http from 'node:http';
import { createCache, DEFAULT_TTL_MS, type Cache } from './cache.js';
import { STATE_HEADER } from './ipc-route.js';
import { DOWNLOAD_DEADLINE_MS, withDeadline } from './ipc-state.js';
import type { McpOptions } from './mcp.js';
import { comunidadDe } from './ocupados.js';
import { downloadPiramide, type Consulta } from './piramide-data.js';
import type { Piramide } from './piramide.js';
import { semillaDe } from './piramide-grabada.js';

/** Descarga de la pirámide de un territorio y unos años (por defecto, España con el primer y el último año). */
export type Descarga = (opts: McpOptions, now: Date) => Promise<Piramide>;

/** Lo publicado de «piramide»: los últimos datos buenos y si la última actualización falló. */
export interface PiramideState {
  data: Piramide;
  fallo: boolean;
}

/** Lo guardado de «piramide»: los últimos datos buenos y, si se da, el dato de partida (las respuestas grabadas del INE). */
export interface PiramideStore {
  last?: PiramideState;
  seed?: () => Promise<Piramide>;
  /** Lo más que espera una visita a la descarga si hay respaldo (por defecto, PIRAMIDE_ESPERA_MS). */
  esperaMs?: number;
}

export type PiramideCache = Cache<PiramideState> & { store: PiramideStore };

export function createPiramideCache(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number, seed?: () => Promise<Piramide>): PiramideCache {
  return { ...createCache<PiramideState>(ttlMs, clock), store: { seed } };
}

/** Sin datos buenos anteriores: el dato de partida, marcado como no actualizado; lanza `e` si no hay dato de partida. */
async function dePartida(store: PiramideStore, e: unknown): Promise<PiramideState> {
  if (store.seed === undefined) throw e;
  return { data: await store.seed(), fallo: true };
}

/**
 * Descarga la pirámide: si sale bien sustituye lo publicado; si falla conserva los últimos datos buenos (o, si aún no hay,
 * el dato de partida) y los marca.
 */
export async function refreshPiramide(opts: McpOptions, store: PiramideStore, now: Date, deadlineMs = DOWNLOAD_DEADLINE_MS, download: Descarga = downloadPiramide): Promise<{ value: PiramideState; cacheable: boolean }> {
  try {
    store.last = { data: await withDeadline(download(opts, now), deadlineMs), fallo: false };
    return { value: store.last, cacheable: true };
  } catch (e) {
    store.last = store.last === undefined ? await dePartida(store, e) : { ...store.last, fallo: true };
    console.error('piramide-data', e);
    return { value: store.last, cacheable: false };
  }
}

/** Estado que viaja con los datos (misma cabecera que la serie del IPC: lo lee el navegador para los avisos). */
export function estadoHeader(s: PiramideState): string {
  return JSON.stringify({ ultima_descarga: s.data.fecha_descarga, fallo: s.fallo, cambios: [] });
}

/** Lo más que espera una visita a la descarga si ya hay algo que enseñar (los últimos datos buenos o el dato de partida). */
export const PIRAMIDE_ESPERA_MS = 1500;

/** Lo que se enseña si la descarga tarda: los últimos datos buenos o, si aún no hay, el dato de partida marcado; undefined si no hay nada. */
export function respaldoDe(store: PiramideStore): (() => Promise<PiramideState>) | undefined {
  const { last, seed } = store;
  if (last !== undefined) return () => Promise.resolve(last);
  if (seed === undefined) return undefined;
  return async () => ({ data: await seed(), fallo: true });
}

/** La descarga o, si tarda más de `esperaMs` y hay respaldo, el respaldo (la descarga sigue y llena la caché). */
export async function sinEsperar(descarga: Promise<PiramideState>, respaldo: (() => Promise<PiramideState>) | undefined, esperaMs: number): Promise<PiramideState> {
  if (respaldo === undefined) return descarga;
  let timer: NodeJS.Timeout | undefined;
  const tarde = new Promise<PiramideState>((resolve, reject) => {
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

/**
 * Consulta «piramide» (GET): los datos con su estado; 503 si el INE falla y no hay datos anteriores. Si el INE tarda y ya
 * hay algo que enseñar, no hace esperar a la página: lo sirve a los `esperaMs` de su caché.
 */
export async function servePiramide(opts: McpOptions, cache: PiramideCache, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS, download: Descarga = downloadPiramide): Promise<void> {
  try {
    const respaldo = respaldoDe(cache.store);
    const state = await sinEsperar(cache.get(() => refreshPiramide(opts, cache.store, new Date(), deadlineMs, download)), respaldo, cache.store.esperaMs ?? PIRAMIDE_ESPERA_MS);
    const body = JSON.stringify(state.data, null, 2);
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', [STATE_HEADER]: estadoHeader(state), 'content-length': Buffer.byteLength(body) }).end(body);
  } catch (e) {
    console.error('piramide-data', e);
    res.writeHead(503, { 'content-type': 'text/plain' }).end('Datos no disponibles');
  }
}

/** Cachés de las pirámides que no son la de España con sus años por defecto, una por territorio y par de años. */
export interface PiramideTerritorios {
  ttlMs: number;
  clock: (() => number) | undefined;
  caches: Map<string, PiramideCache>;
}

export function createPiramideTerritorios(ttlMs: number = DEFAULT_TTL_MS, clock?: () => number): PiramideTerritorios {
  return { ttlMs, clock, caches: new Map() };
}

/** Caché de una consulta: la ya creada o una nueva, en su primer uso (con su dato de partida, si se da). */
export function cacheDe(t: PiramideTerritorios, clave: string, seed?: () => Promise<Piramide>): PiramideCache {
  let cache = t.caches.get(clave);
  if (cache === undefined) {
    cache = createPiramideCache(t.ttlMs, t.clock, seed);
    t.caches.set(clave, cache);
  }
  return cache;
}

/** Lo que pide una dirección de la consulta «piramide»: el territorio (su trozo de ruta) y, si se dan, los dos años. */
export interface Pedido {
  slug: string;
  consulta: Consulta;
  predeterminada: boolean;
}

/** Año de un parámetro (cuatro cifras); undefined si no lo es. */
export function anioDe(valor: string | null): number | undefined {
  return valor !== null && /^\d{4}$/.test(valor) ? Number(valor) : undefined;
}

/** Los dos años de la dirección: los dos, ninguno (undefined) o null si solo viene uno. */
export function aniosDeUrl(params: URLSearchParams): [number, number] | undefined | null {
  const a = anioDe(params.get('anio1'));
  const b = anioDe(params.get('anio2'));
  if (a === undefined || b === undefined) return a === b ? undefined : null;
  return [a, b];
}

/** Consulta del territorio de un trozo de ruta: España ({}), una comunidad o null si no es un territorio. */
export function consultaDe(slug: string): Consulta | null {
  if (slug === 'espana') return {};
  const comunidad = comunidadDe(slug);
  return comunidad === undefined ? null : { comunidad };
}

/** Territorio y años de una dirección (`/data/piramide/<territorio>.json?anio1=2010&anio2=2020`); undefined si no es válida. */
export function pedidoDe(url: string | undefined): Pedido | undefined {
  const u = new URL(String(url), 'https://app');
  const m = /^\/data\/piramide\/([a-z-]+)\.json$/.exec(u.pathname);
  if (m === null) return undefined;
  const slug = String(m[1]);
  const territorio = consultaDe(slug);
  const anios = aniosDeUrl(u.searchParams);
  if (territorio === null || anios === null) return undefined;
  return { slug, consulta: anios === undefined ? territorio : { ...territorio, anios }, predeterminada: slug === 'espana' && anios === undefined };
}

/**
 * Consulta de un territorio o de unos años concretos, con su propia caché y, si el territorio y los años están grabados,
 * con su pirámide grabada como dato de partida (si el INE falla o tarda); 503 si el INE falla y no hay nada que enseñar.
 */
export async function servePiramidePedido(opts: McpOptions, t: PiramideTerritorios, pedido: Pedido, res: http.ServerResponse, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  const clave = `${pedido.slug}|${String(pedido.consulta.anios?.join('-'))}`;
  await servePiramide(opts, cacheDe(t, clave, semillaDe(pedido.slug, pedido.consulta.anios)), res, deadlineMs, (o, now) => downloadPiramide(o, now, pedido.consulta));
}
