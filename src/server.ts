import http from 'node:http';
import { compute, sentence } from './compute.js';
import { fetchSeries } from './flow.js';
import type { McpOptions } from './mcp.js';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';
import { renderPage, renderSources, renderStaleNotice } from './render.js';
import { isStale, latestLabel } from './stale.js';
import { connect } from './session.js';
import { createCache, DEFAULT_TTL_MS, type Cache, type Loaded } from './cache.js';

const FALLBACK = 'No se han podido obtener los datos del INE en este momento.';

export interface Page {
  phrase: string;
  chart: string;
  notice: string;
}

export type PageCache = Cache<Page>;

export function createPageCache(ttlMs?: number, clock?: () => number): PageCache {
  return createCache<Page>(ttlMs, clock);
}

export async function buildPage(opts: McpOptions, now: Date = new Date()): Promise<Page> {
  return (await loadPage(opts, now)).value;
}

async function loadPage(opts: McpOptions, now: Date): Promise<Loaded<Page>> {
  try {
    const conn = await connect(opts);
    const { ipc, salarios } = await fetchSeries(conn);
    const r = compute(salarios.years, ipc.years);
    const data = chartData(ipc.years, salarios.years);
    const sources = renderSources([ipc.source, salarios.source]);
    const stale = isStale([ipc.source.updated, salarios.source.updated], now);
    const notice = stale ? renderStaleNotice(latestLabel([ipc.source, salarios.source])) : '';
    const page = { phrase: r ? sentence(r) : FALLBACK, chart: data ? renderChart(data, sources) : '', notice };
    return { value: page, cacheable: r !== undefined && data !== undefined };
  } catch (e) {
    console.error('buildPage', e);
    return { value: { phrase: FALLBACK, chart: '', notice: '' }, cacheable: false };
  }
}

/** Calienta la sesión MCP y su catálogo del INE antes de la primera visita. */
export async function warmUp(opts: McpOptions, cache: PageCache = createPageCache()): Promise<void> {
  await cache.get(() => loadPage(opts, new Date()));
}

export function createApp(opts: McpOptions, cache: PageCache = createPageCache()): http.Server {
  return http.createServer((req, res) => {
    const path = String(req.url).split('?')[0];
    if (req.method !== 'GET' || (path !== '/' && path !== '/health')) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      return;
    }
    if (path === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
      return;
    }
    void cache.get(() => loadPage(opts, new Date())).then(({ phrase, chart, notice }) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(renderPage(phrase, chart, notice));
    });
  });
}

export const DEFAULT_PORT = 8080;

export function portOf(env: NodeJS.ProcessEnv): number {
  return Number(env.PORT ?? DEFAULT_PORT);
}

/** Vigencia de la caché de la portada: CACHE_TTL_SECONDS (segundos) o 1 hora por defecto. */
export function ttlOf(env: NodeJS.ProcessEnv): number {
  const s = Number(env.CACHE_TTL_SECONDS);
  return Number.isFinite(s) && s > 0 ? s * 1000 : DEFAULT_TTL_MS;
}

export function logCall(tool: string, series: string): void {
  console.log(`mcp ${series} ${tool}`);
}

export function start(env: NodeJS.ProcessEnv): http.Server {
  const url = env.INE_MCP_URL;
  if (!url) throw new Error('INE_MCP_URL no definida');
  const opts = { url, log: logCall };
  const cache = createPageCache(ttlOf(env));
  const server = createApp(opts, cache).listen(portOf(env));
  void warmUp(opts, cache);
  return server;
}
