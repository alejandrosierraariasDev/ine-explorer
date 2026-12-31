import { SIN_CONEXION_PATH, SIN_CONEXION_SCRIPT, SW_PATH, SW_SCRIPT } from './offline.js';
import http from 'node:http';
import { LANG_PATH } from './i18n.js';
import { compute, figure, sentence, type Figure } from './compute.js';
import { fetchSeries } from './flow.js';
import type { McpOptions } from './mcp.js';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';
import { EXPLORE_PATH, FAVICON_PATH, FAVICON_SVG, RELACIONES_PATH, renderPage, renderSources, renderStaleNotice } from './render.js';
import { DATA_README, DATA_README_PATH, EXPLORE, FONTS, LANG } from './fonts.js';
import { isStale, latestLabel } from './stale.js';
import { connect } from './session.js';
import { createCache, DEFAULT_TTL_MS, type Cache, type Loaded } from './cache.js';

import { COMPARAR_PATH, PARO_PATHS } from './comparar.js';
import { CONTRATO_PATH, renderContratoDoc } from './contrato-page.js';
import { COMPARAR, COMPARAR_JSON } from './comparar-snapshot.js';
import { parDePath, CRUCE_PATH, CRUCE_RENTA_PARO_PATH } from './cruce.js';
import { CRUCE_EJEMPLO } from './cruce-snapshot.js';
import { createCruceCache, createCruceParCache, refreshCruce, serveCruce, servePar, serveRentaParo, type CruceCache } from './cruce-route.js';
import { SERIE_DOC_PATH, SERIE_PATH } from './serie.js';
import { DATA_PATH, UPDATE_PATH, createDataCache, serveData, serveParo, serveSerie, serveUpdate, warmParo, type DataCache, type DataConfig as IpcConfig, type Seed } from './ipc-route.js';
import { paroGrabadoEstado, rentaParoGrabada } from './grabado.js';
import { piramideGrabadaDe } from './piramide-grabada.js';
import { DOWNLOAD_DEADLINE_MS, deadlineOf } from './ipc-state.js';
import { DISPERSION_FILTROS_PATH, DISPERSION_FILTROS_SCRIPT } from './dispersion-filtros.js';
import { DISPERSION_SCRIPT, DISPERSION_SCRIPT_PATH } from './dispersion-view.js';
import { GRAFICOS_DEMO_HTML, GRAFICOS_DEMO_PATH } from './graficos-demo.js';
import { EXPLORADOR_HTML, EXPLORADOR_PATH, EXPLORADOR_SCRIPT, EXPLORADOR_SCRIPT_PATH } from './explorador-page.js';
import { RELACIONES_HTML, RELACIONES_SCRIPT_PATH } from './relaciones-page.js';
import { CLIENT_SCRIPT } from './relaciones-view.js';
import { HEAT_SCRIPT } from './heatmap-page.js';
import { HEAT_SCRIPT_PATH } from './heatmap-view.js';
import { AREAS_PATH, AREAS_SCRIPT, conAreas } from './ocupados-page.js';
import { OCUPADOS_PATH } from './ocupados.js';
import { createOcupadosCache, createOcupadosTerritorios, refreshOcupados, serveOcupados, serveOcupadosTerritorio, comunidadDeUrl, type OcupadosCache, type OcupadosTerritorios } from './ocupados-route.js';
import { conPiramide, PIRAMIDE_SCRIPT, PIRAMIDE_SCRIPT_PATH } from './piramide-page.js';
import { createPiramideCache, createPiramideTerritorios, pedidoDe, servePiramide, servePiramidePedido, type PiramideCache, type PiramideTerritorios } from './piramide-route.js';
import { conGraficoIpc, PORTADA_IPC_PATH, PORTADA_IPC_SCRIPT } from './ipc-portada-page.js';
import { IPC_FILTROS_PATH, IPC_FILTROS_SCRIPT } from './ipc-filtros-page.js';
import { conCalor, HEAT_PORTADA_PATH, HEAT_PORTADA_SCRIPT } from './heatmap-portada-page.js';
import { VISTAS_DOCS } from './vistas-page.js';
import { FICHA_IPC_PATH, fichaBody, fichaDe, type FichaIpc } from './ficha-ipc.js';

const FALLBACK = 'Datos no disponibles: el INE no responde en este momento.';
export const DEADLINE_MS = 10_000;

interface Good {
  page: Page;
  at: Date;
}

export interface Store {
  good?: Good;
}

export interface Page {
  phrase: string;
  chart: string;
  notice: string;
  figure?: Figure;
  /** Último dato y fecha de actualización del IPC (la ficha de su fuente), para el Explorador. */
  ficha?: FichaIpc;
}

export type PageCache = Cache<Page> & { store: Store };

export function createPageCache(ttlMs?: number, clock?: () => number): PageCache {
  return { ...createCache<Page>(ttlMs, clock), store: {} };
}

export async function buildPage(opts: McpOptions, now: Date = new Date()): Promise<Page> {
  return (await loadPage(opts, now, {})).value;
}

const pad = (n: number): string => String(n).padStart(2, '0');

export function renderSavedNotice(at: Date): string {
  const d = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
  const t = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return `<p class="notice notice-saved" role="status">Se muestran los últimos datos guardados: datos del ${d} (${t}).</p>`;
}

function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('El MCP no responde a tiempo')), ms);
  });
  return Promise.race([p, limit]).finally(() => clearTimeout(timer));
}

export async function loadPage(opts: McpOptions, now: Date, store: Store, deadlineMs = DEADLINE_MS): Promise<Loaded<Page>> {
  const fresh = await tryLoad(opts, now, deadlineMs);
  if (fresh.cacheable) {
    store.good = { page: fresh.value, at: now };
    return fresh;
  }
  const good = store.good;
  if (good === undefined) return fresh;
  return { value: { ...good.page, notice: renderSavedNotice(good.at) }, cacheable: false };
}

async function tryLoad(opts: McpOptions, now: Date, deadlineMs: number): Promise<Loaded<Page>> {
  try {
    return await withDeadline(fetchPage(opts, now), deadlineMs);
  } catch (e) {
    console.error('buildPage', e);
    return { value: { phrase: FALLBACK, chart: '', notice: '' }, cacheable: false };
  }
}

async function fetchPage(opts: McpOptions, now: Date): Promise<Loaded<Page>> {
  const conn = await connect(opts);
  const { ipc, salarios } = await fetchSeries(conn);
  const r = compute(salarios.years, ipc.years);
  const data = chartData(ipc.years, salarios.years);
  const sources = renderSources([ipc.source, salarios.source]);
  const stale = isStale([ipc.source.updated, salarios.source.updated], now);
  const notice = stale ? renderStaleNotice(latestLabel([ipc.source, salarios.source])) : '';
  const trend = r ? figure(r).trend : undefined;
  const page: Page = { phrase: r ? sentence(r) : FALLBACK, chart: data ? renderChart(data, sources, trend) : '', notice, ...(r ? { figure: figure(r) } : {}), ficha: fichaDe(ipc.source) };
  return { value: page, cacheable: r !== undefined && data !== undefined };
}

/** Calienta la sesión MCP y su catálogo del INE antes de la primera visita. */
export async function warmUp(opts: McpOptions, cache: PageCache = createPageCache()): Promise<void> {
  await cache.get(() => loadPage(opts, new Date(), cache.store));
}

/** Plazo del calentamiento inicial: pasado este tiempo sin datos, la app se da por lista y sirve el aviso. */
export const WARMUP_BUDGET_MS = 60_000;
/** Pausa entre dos intentos de calentamiento. */
export const WARMUP_PAUSE_MS = 2_000;

/** Estado de arranque que publica `/health`: `ready` indica que la portada ya se puede servir. */
export interface Health {
  ready: boolean;
}

const pause = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Repite el calentamiento hasta que hay una portada completa guardada o `giveUp()` dice que ya no hay que seguir.
 * La primera carga contra un MCP recién arrancado puede superar el límite de la página: sin reintento, la primera
 * visita se quedaría sin gráfico.
 */
export async function warmUntilReady(opts: McpOptions, cache: PageCache, giveUp: () => boolean, pauseMs = WARMUP_PAUSE_MS): Promise<void> {
  while (!giveUp()) {
    await warmUp(opts, cache);
    if (cache.store.good !== undefined) return;
    await pause(pauseMs);
  }
}

/** Intentos como mucho del calentamiento de la renta y el paro (cada uno con el plazo de descarga). */
export const WARMUP_CRUCE_INTENTOS = 3;

/**
 * Calienta la renta y el paro de «cruce» (capa de datos) antes de la primera visita: repite la descarga hasta tenerla
 * guardada en su caché, hasta `WARMUP_CRUCE_INTENTOS` intentos o hasta que `giveUp()` diga que ya no hay que seguir.
 * Sin esto, la primera visita pediría la descarga completa al INE y podría quedarse sin el gráfico de dispersión.
 */
export async function warmCruce(opts: McpOptions, cruce: CruceCache, giveUp: () => boolean, pauseMs = WARMUP_PAUSE_MS, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  for (let intento = 1; intento <= WARMUP_CRUCE_INTENTOS; intento++) {
    if (giveUp() || (await warmCruceOnce(opts, cruce, deadlineMs))) return;
    if (intento < WARMUP_CRUCE_INTENTOS) await pause(pauseMs);
  }
}

/** Un intento del calentamiento de la renta y el paro: true si los dejó en la caché. */
async function warmCruceOnce(opts: McpOptions, cruce: CruceCache, deadlineMs: number): Promise<boolean> {
  try {
    await cruce.get(() => refreshCruce(opts, cruce.store, new Date(), deadlineMs));
    return true;
  } catch (e) {
    console.error('warm renta-paro', e);
    return false;
  }
}

/**
 * Calienta los ocupados por sector (consulta «ocupados-sector») hasta tener datos buenos guardados o hasta que
 * `giveUp()` diga que ya no hay que seguir. Sin esto, la primera visita lanzaría la descarga en frío de la EPA y la
 * sección «Relaciones» se quedaría con el aviso de error.
 */
export async function warmOcupados(opts: McpOptions, ocupados: OcupadosCache, giveUp: () => boolean, pauseMs = WARMUP_PAUSE_MS, deadlineMs = DOWNLOAD_DEADLINE_MS): Promise<void> {
  while (!giveUp()) {
    try {
      await ocupados.get(() => refreshOcupados(opts, ocupados.store, new Date(), deadlineMs));
      return;
    } catch (e) {
      console.error('ocupados-data', e);
    }
    await pause(pauseMs);
  }
}

const RENDERED = new WeakMap<Page, Buffer>();

/** HTML de la portada (siempre con el gráfico del IPC, la cuadrícula de calor y la pirámide), generado una sola vez por cada página cacheada. */
export function htmlOf(page: Page): Buffer {
  let body = RENDERED.get(page);
  if (body === undefined) {
    body = Buffer.from(conGraficoIpc(conCalor(conPiramide(conAreas(renderPage(page.phrase, page.chart, page.notice, page.figure))))), 'utf8');
    RENDERED.set(page, body);
  }
  return body;
}

/** `/health`: 200 cuando la app está lista para servir la portada; 503 mientras dura el calentamiento inicial. */
function replyHealth(res: http.ServerResponse, health: Health): void {
  const [status, text] = health.ready ? ([200, 'ok'] as const) : ([503, 'starting'] as const);
  res.writeHead(status, { 'content-type': 'text/plain' }).end(text);
}

/** Ficha del IPC (JSON, sin caché del navegador); 404 si la portada no la tiene (el INE no la dio). */
export function replyFicha(res: http.ServerResponse, ficha: FichaIpc | undefined): void {
  if (ficha === undefined) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    return;
  }
  const body = fichaBody(ficha);
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(body) }).end(body);
}

/** Ficha del IPC (GET), de la misma portada cacheada (sin otra descarga del INE); false si la petición no es para ella. */
export function routeFicha(opts: McpOptions, { cache, data }: { cache: PageCache; data: DataCache }, req: http.IncomingMessage, res: http.ServerResponse): boolean {
  if (req.method !== 'GET' || String(req.url).split('?')[0] !== FICHA_IPC_PATH) return false;
  void cache.get(() => loadFresh(opts, cache, data)).then((page) => replyFicha(res, page.ficha));
  return true;
}

interface Asset {
  type: string;
  body: string | Buffer;
}

/** Recursos fijos que la portada pide a su propio origen: el icono y las fuentes autoalojadas. */
const ASSETS = new Map<string, Asset>([[FAVICON_PATH, { type: 'image/svg+xml', body: FAVICON_SVG }]]);
ASSETS.set(LANG_PATH, { type: 'text/javascript; charset=utf-8', body: LANG });
ASSETS.set(SW_PATH, { type: 'text/javascript; charset=utf-8', body: SW_SCRIPT });
ASSETS.set(SIN_CONEXION_PATH, { type: 'text/javascript; charset=utf-8', body: SIN_CONEXION_SCRIPT });
ASSETS.set(EXPLORE_PATH, { type: 'text/javascript; charset=utf-8', body: EXPLORE });
ASSETS.set(DATA_README_PATH, { type: 'text/markdown; charset=utf-8', body: DATA_README });
// Página «Relaciones» (también sin extensión) y su script: fijos, los datos los lee el navegador de DATA_PATH.
const RELACIONES: Asset = { type: 'text/html; charset=utf-8', body: RELACIONES_HTML };
ASSETS.set(RELACIONES_PATH, RELACIONES);
ASSETS.set(RELACIONES_PATH.replace('.html', ''), RELACIONES);
const EXPLORADOR: Asset = { type: 'text/html; charset=utf-8', body: EXPLORADOR_HTML };
ASSETS.set(EXPLORADOR_PATH, EXPLORADOR);
ASSETS.set(EXPLORADOR_PATH.replace('.html', ''), EXPLORADOR);
const GRAFICOS_DEMO: Asset = { type: 'text/html; charset=utf-8', body: GRAFICOS_DEMO_HTML };
// Página propia de cada vista (FACT-94), también sin extensión: fijas, como «Relaciones»; leen los mismos datos.
for (const [path, body] of VISTAS_DOCS) {
  const vista: Asset = { type: 'text/html; charset=utf-8', body };
  ASSETS.set(path, vista);
  ASSETS.set(path.replace('.html', ''), vista);
}
ASSETS.set(GRAFICOS_DEMO_PATH, GRAFICOS_DEMO);
ASSETS.set(`${GRAFICOS_DEMO_PATH}/`, GRAFICOS_DEMO);
ASSETS.set(EXPLORADOR_SCRIPT_PATH, { type: 'text/javascript; charset=utf-8', body: EXPLORADOR_SCRIPT });
ASSETS.set(RELACIONES_SCRIPT_PATH, { type: 'text/javascript; charset=utf-8', body: CLIENT_SCRIPT });
ASSETS.set(DISPERSION_FILTROS_PATH, { type: 'text/javascript; charset=utf-8', body: DISPERSION_FILTROS_SCRIPT });
ASSETS.set(DISPERSION_SCRIPT_PATH, { type: 'text/javascript; charset=utf-8', body: DISPERSION_SCRIPT });
// Gráfico del IPC de la portada: lo carga public/explore.js y lee la consulta «serie».
ASSETS.set(PORTADA_IPC_PATH, { type: 'text/javascript; charset=utf-8', body: PORTADA_IPC_SCRIPT });
// Sección «Relaciones» de la portada (ocupados por sector): la carga el script del IPC y lee la consulta «ocupados-sector».
ASSETS.set(AREAS_PATH, { type: 'text/javascript; charset=utf-8', body: AREAS_SCRIPT });
const CONTRATO: Asset = { type: 'text/html; charset=utf-8', body: renderContratoDoc(COMPARAR, CRUCE_EJEMPLO) };
ASSETS.set(CONTRATO_PATH, CONTRATO);
ASSETS.set(CONTRATO_PATH.replace('.html', ''), CONTRATO);
ASSETS.set(COMPARAR_PATH, { type: 'application/json; charset=utf-8', body: COMPARAR_JSON });
ASSETS.set(HEAT_SCRIPT_PATH, { type: 'text/javascript; charset=utf-8', body: HEAT_SCRIPT });
// Cuadrícula de calor de la portada (sección «Relaciones»): la carga public/explore.js y lee «comparar territorios».
ASSETS.set(IPC_FILTROS_PATH, { type: 'text/javascript; charset=utf-8', body: IPC_FILTROS_SCRIPT });
ASSETS.set(HEAT_PORTADA_PATH, { type: 'text/javascript; charset=utf-8', body: HEAT_PORTADA_SCRIPT });
// Pirámide de población de «Relaciones» (página y portada): lee la consulta «piramide».
ASSETS.set(PIRAMIDE_SCRIPT_PATH, { type: 'text/javascript; charset=utf-8', body: PIRAMIDE_SCRIPT });
for (const [path, body] of FONTS) ASSETS.set(path, { type: 'font/woff2', body });

/**
 * Ajustes de la capa de datos: `paro` es la caché de la tasa de paro y `paroSeed` su último dato bueno de partida (sin
 * caché propia, la app parte de la tasa de paro grabada, la que publica la web); `cruce`, la caché de renta y paro (por
 * defecto una propia, de 1 hora).
 */
export type DataConfig = Partial<IpcConfig> & { paro?: DataCache; paroSeed?: Seed; cruce?: CruceCache; crucePar?: CruceCache };

/** Ajustes de las rutas de datos: los del IPC y la caché de renta y paro. */
type RouteConfig = IpcConfig & { cruce: CruceCache; crucePar: CruceCache };

/** Configuración de la app: la de los datos del IPC y, si se dan, las cachés de la consulta «ocupados-sector». */
export interface AppConfig extends DataConfig {
  ocupados?: OcupadosCache;
  /** Cachés de los ocupados por sector de las comunidades autónomas (se descargan a demanda, al pedirlas). */
  ocupadosTerritorios?: OcupadosTerritorios;
  /** Caché de la pirámide de población (consulta «piramide»). */
  piramide?: PiramideCache;
  /** Cachés de la pirámide de cada territorio y par de años. */
  piramideTerritorios?: PiramideTerritorios;
}

/** Consulta «cruce» y ficheros propios de renta y paro (último año, años y cada año; GET); false si la petición no es para ninguno de los dos. */
function routeCruce(opts: McpOptions, { cruce: completa, crucePar, deadlineMs }: RouteConfig, req: http.IncomingMessage, res: http.ServerResponse): boolean {
  const [path, query] = String(req.url).split('?');
  if (req.method !== 'GET') return false;
  // La completa, con la de los pares a la que recurrir si no sale bien (periodos, cada año, la consulta y los pares).
  const cruce: CruceCache = { ...completa, par: crucePar };
  if (path === CRUCE_PATH) void serveCruce(opts, cruce, query, res, deadlineMs);
  else if (path === CRUCE_RENTA_PARO_PATH) void serveRentaParo(opts, cruce, res, deadlineMs);
  // Los periodos y cada año de renta y paro son ficheros del par (renta, paro): `servePar` los sirve de la misma capa de datos.
  else if (parDePath(String(path)) !== undefined) void servePar(opts, cruce, String(path), res, deadlineMs);
  else return false;
  return true;
}

/** Las cachés de la capa de datos: la del IPC (fichero propio y «serie») y la de la tasa de paro («comparar territorios»). */
export interface DataCaches {
  data: DataCache;
  paro: DataCache;
  paroSeed?: Seed;
}

const SERIE_PATHS = new Set([SERIE_PATH, SERIE_DOC_PATH, SERIE_DOC_PATH.replace('.html', '')]);

/** Consultas de datos (GET); false si la ruta no es de ninguna. */
function routeGet(opts: McpOptions, { data, paro, paroSeed }: DataCaches, config: IpcConfig, { path, query }: { path: string; query: string | undefined }, res: http.ServerResponse): boolean {
  if (PARO_PATHS.includes(path)) {
    void serveParo(opts, paro, res, config.deadlineMs, paroSeed);
    return true;
  }
  if (SERIE_PATHS.has(path)) {
    void serveSerie(opts, data, res, { doc: path !== SERIE_PATH, query }, config.deadlineMs);
    return true;
  }
  if (path === DATA_PATH) {
    void serveData(opts, data, res, config.deadlineMs);
    return true;
  }
  return false;
}

/** Consultas de datos (GET) y descarga a demanda (POST); false si la petición no es de ninguna. */
function routeData(opts: McpOptions, caches: DataCaches, config: RouteConfig, req: http.IncomingMessage, res: http.ServerResponse): boolean {
  if (routeCruce(opts, config, req, res)) return true;
  const [path, query] = String(req.url).split('?');
  if (req.method === 'GET') return routeGet(opts, caches, config, { path: String(path), query }, res);
  if (req.method === 'POST' && path === UPDATE_PATH) {
    void serveUpdate(opts, caches.data, req, res, config);
    return true;
  }
  return false;
}

/**
 * Carga la portada y, si trae datos nuevos del INE, da por caducada la consulta «serie»: el gráfico del IPC que la
 * portada pide justo después muestra los mismos datos que el resto de la página, sin esperar a que caduque su caché.
 */
export async function loadFresh(opts: McpOptions, cache: PageCache, data: DataCache, now: Date = new Date()): Promise<Loaded<Page>> {
  const loaded = await loadPage(opts, now, cache.store);
  if (loaded.cacheable) data.invalidate();
  return loaded;
}

/** Ajustes de `createApp` con sus valores por defecto. */
function appConfigOf(config: AppConfig): { paro: DataCache; paroSeed: AppConfig['paroSeed']; ocupados: OcupadosCache; territorios: OcupadosTerritorios; piramide: PiramideCache; piramideTerritorios: PiramideTerritorios; ipc: RouteConfig } {
  const paro = config.paro ?? createDataCache();
  const paroSeed = config.paroSeed ?? (config.paro === undefined ? paroGrabadoEstado : undefined);
  const ocupados = config.ocupados ?? createOcupadosCache();
  const territorios = config.ocupadosTerritorios ?? createOcupadosTerritorios();
  const ipc: RouteConfig = { allowFakeDate: config.allowFakeDate ?? false, deadlineMs: config.deadlineMs ?? DOWNLOAD_DEADLINE_MS, cruce: config.cruce ?? createCruceCache(), crucePar: config.crucePar ?? createCruceParCache() };
  return { paro, paroSeed, ocupados, territorios, ...piramideConfigOf(config), ipc };
}

/** Cachés de la pirámide de `createApp`: las dadas o, si no, unas nuevas con la vigencia por defecto. */
function piramideConfigOf(config: AppConfig): { piramide: PiramideCache; piramideTerritorios: PiramideTerritorios } {
  return { piramide: config.piramide ?? createPiramideCache(undefined, undefined, () => piramideGrabadaDe('espana')), piramideTerritorios: config.piramideTerritorios ?? createPiramideTerritorios() };
}

/**
 * Consulta «ocupados-sector» (GET): la de España por su ruta y su caché de siempre y la de cada comunidad autónoma,
 * descargada a demanda con su propia caché; false si la petición no es de ninguna.
 */
function routeOcupados(opts: McpOptions, c: { ocupados: OcupadosCache; territorios: OcupadosTerritorios; deadlineMs: number }, req: http.IncomingMessage, res: http.ServerResponse): boolean {
  if (req.method !== 'GET') return false;
  if (String(req.url).split('?')[0] === OCUPADOS_PATH) {
    void serveOcupados(opts, c.ocupados, res, c.deadlineMs);
    return true;
  }
  const comunidad = comunidadDeUrl(req.url);
  if (comunidad === undefined) return false;
  void serveOcupadosTerritorio(opts, c.territorios, comunidad, res, c.deadlineMs);
  return true;
}

/** Consulta «piramide» (GET): la de España con su caché; false si la petición no es de ella. */
export function routePiramide(opts: McpOptions, c: { piramide: PiramideCache; piramideTerritorios: PiramideTerritorios; deadlineMs: number }, req: http.IncomingMessage, res: http.ServerResponse): boolean {
  if (req.method !== 'GET') return false;
  const pedido = pedidoDe(req.url);
  if (pedido === undefined) return false;
  if (pedido.predeterminada) void servePiramide(opts, c.piramide, res, c.deadlineMs);
  else void servePiramidePedido(opts, c.piramideTerritorios, pedido, res, c.deadlineMs);
  return true;
}

/**
 * Caché HTTP de la portada (FACT-97). Con el service worker (contexto seguro) no cuenta: el worker revalida siempre con
 * el servidor. Sin él (la app abierta por un host sin HTTPS, como `http://app:8080`, o con los workers bloqueados) es lo
 * único que deja abrir la portada sin red: el navegador solo usa sin red una copia aún vigente. Al recargar con conexión
 * el navegador revalida el documento, así que los datos nuevos llegan en esa recarga; `last-modified` (la hora de esta
 * respuesta) es la fecha del aviso «Sin conexión: mostrando datos guardados del …» (`document.lastModified`).
 */
export const PORTADA_CACHE_CONTROL = 'private, max-age=300';

/** Recursos estáticos, /health y 404; false solo si la petición es la portada (GET /). */
function routeStatic(req: http.IncomingMessage, res: http.ServerResponse, health: Health): boolean {
  const path = String(req.url).split('?')[0];
  const asset = req.method === 'GET' ? ASSETS.get(String(path)) : undefined;
  if (asset !== undefined) {
    res.writeHead(200, { 'content-type': asset.type, 'cache-control': 'public, max-age=86400', 'content-length': Buffer.byteLength(asset.body) }).end(asset.body);
    return true;
  }
  if (req.method !== 'GET' || (path !== '/' && path !== '/health')) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    return true;
  }
  if (path === '/health') {
    replyHealth(res, health);
    return true;
  }
  return false;
}

export function createApp(opts: McpOptions, cache: PageCache = createPageCache(), health: Health = { ready: true }, data: DataCache = createDataCache(), config: AppConfig = {}): http.Server {
  const { paro, paroSeed, ocupados, territorios, piramide, piramideTerritorios, ipc } = appConfigOf(config);
  return http.createServer((req, res) => {
    if (routePiramide(opts, { piramide, piramideTerritorios, deadlineMs: ipc.deadlineMs }, req, res)) return;
    if (routeOcupados(opts, { ocupados, territorios, deadlineMs: ipc.deadlineMs }, req, res)) return;
    if (routeData(opts, { data, paro, paroSeed }, ipc, req, res)) return;
    if (routeFicha(opts, { cache, data }, req, res)) return;
    if (routeStatic(req, res, health)) return;
    void cache.get(() => loadFresh(opts, cache, data)).then((page) => {
      const body = htmlOf(page);
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': PORTADA_CACHE_CONTROL,
        'last-modified': new Date().toUTCString(),
        'content-length': body.length,
      });
      res.end(body);
    });
  });
}

export const DEFAULT_PORT = 8080;

export function portOf(env: NodeJS.ProcessEnv): number {
  return Number(env.PORT ?? DEFAULT_PORT);
}

/**
 * Vigencia de la caché de la portada, en segundos: INE_CACHE_TTL_SECONDS o, si no está o está vacía, CACHE_TTL_SECONDS.
 * 0 = sin caché (cada visita vuelve a consultar el INE); vacío, no numérico o negativo → 1 hora.
 */
export function ttlOf(env: NodeJS.ProcessEnv): number {
  return msOf(env.INE_CACHE_TTL_SECONDS?.trim() || env.CACHE_TTL_SECONDS, DEFAULT_TTL_MS);
}

/** Segundos (texto) → milisegundos; vacío, no numérico o negativo → `fallback`. */
function msOf(raw: string | undefined, fallback: number): number {
  const text = raw?.trim();
  if (!text) return fallback;
  const s = Number(text);
  return Number.isFinite(s) && s >= 0 ? s * 1000 : fallback;
}

/**
 * Vigencia de la caché de la consulta «serie» (y del fichero de datos del IPC), en segundos: SERIE_CACHE_TTL_SECONDS
 * con las mismas reglas que `ttlOf`; si no está, está vacía o no es válida, la de la portada.
 */
export function serieTtlOf(env: NodeJS.ProcessEnv): number {
  return msOf(env.SERIE_CACHE_TTL_SECONDS, ttlOf(env));
}

/** Cachés de la pirámide (España por defecto y cada territorio o par de años), con la vigencia de INE_CACHE_TTL_SECONDS. */
export function piramideCachesOf(env: NodeJS.ProcessEnv, clock?: () => number): { piramide: PiramideCache; piramideTerritorios: PiramideTerritorios } {
  return { piramide: createPiramideCache(serieTtlOf(env), clock, () => piramideGrabadaDe('espana')), piramideTerritorios: createPiramideTerritorios(serieTtlOf(env), clock) };
}

export function logCall(tool: string, series: string): void {
  console.log(`mcp ${series} ${tool}`);
}

/**
 * Arranca el servidor y calienta la portada y, después, la tasa de paro, la renta y el paro y los ocupados por sector.
 * `/health` responde 503 hasta que hay una portada con datos, la renta y el paro y los ocupados guardados (o se agota el
 * plazo de calentamiento o se cierra el servidor): quien espere a la salud encuentra el gráfico del IPC, la dispersión y
 * la sección «Relaciones» en su primera visita.
 */
export function start(env: NodeJS.ProcessEnv, pauseMs = WARMUP_PAUSE_MS): http.Server {
  const url = env.INE_MCP_URL;
  if (!url) throw new Error('INE_MCP_URL no definida');
  const opts = { url, log: logCall };
  const cache = createPageCache(ttlOf(env));
  const health: Health = { ready: false };
  const cruce = createCruceCache(serieTtlOf(env), undefined, undefined, rentaParoGrabada);
  const crucePar = createCruceParCache(serieTtlOf(env));
  const config = { allowFakeDate: env.IPC_PERMITIR_FECHA_SIMULADA === '1', deadlineMs: deadlineOf(env), cruce, crucePar };
  const paro = createDataCache(serieTtlOf(env));
  const ocupados = createOcupadosCache(serieTtlOf(env));
  const ocupadosTerritorios = createOcupadosTerritorios(serieTtlOf(env));
  const { piramide, piramideTerritorios } = piramideCachesOf(env);
  const server = createApp(opts, cache, health, createDataCache(serieTtlOf(env)), { ...config, paro, paroSeed: paroGrabadoEstado, ocupados, ocupadosTerritorios, piramide, piramideTerritorios }).listen(portOf(env));
  const limit = Date.now() + WARMUP_BUDGET_MS;
  const giveUp = (): boolean => !server.listening || Date.now() >= limit;
  // Uno detrás de otro, para no competir por el MCP recién arrancado: la portada, la tasa de paro de la cuadrícula, la
  // renta y el paro de «cruce» y los ocupados por sector. Quien espere a /health los encuentra ya descargados.
  void warmUntilReady(opts, cache, giveUp, pauseMs)
    .then(() => warmParo(opts, paro, () => !server.listening, config.deadlineMs))
    .then(() => warmCruce(opts, cruce, giveUp, pauseMs, config.deadlineMs))
    .then(() => warmOcupados(opts, ocupados, giveUp, pauseMs, config.deadlineMs))
    .then(() => {
      health.ready = true;
    });
  return server;
}
