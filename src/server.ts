import http from 'node:http';
import { compute, sentence } from './compute.js';
import { fetchSeries } from './flow.js';
import type { McpOptions } from './mcp.js';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';
import { renderPage, renderSources } from './render.js';
import { connect } from './session.js';

const FALLBACK = 'No se han podido obtener los datos del INE en este momento.';

export interface Page {
  phrase: string;
  chart: string;
}

export async function buildPage(opts: McpOptions): Promise<Page> {
  try {
    const conn = await connect(opts);
    const { ipc, salarios } = await fetchSeries(conn);
    const r = compute(salarios.years, ipc.years);
    const data = chartData(ipc.years, salarios.years);
    const sources = renderSources([ipc.source, salarios.source]);
    return { phrase: r ? sentence(r) : FALLBACK, chart: data ? renderChart(data, sources) : '' };
  } catch (e) {
    console.error('buildPage', e);
    return { phrase: FALLBACK, chart: '' };
  }
}

/** Calienta la sesión MCP y su catálogo del INE antes de la primera visita. */
export async function warmUp(opts: McpOptions): Promise<void> {
  await buildPage(opts);
}

export function createApp(opts: McpOptions): http.Server {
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
    void buildPage(opts).then(({ phrase, chart }) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(renderPage(phrase, chart));
    });
  });
}

export const DEFAULT_PORT = 8080;

export function portOf(env: NodeJS.ProcessEnv): number {
  return Number(env.PORT ?? DEFAULT_PORT);
}

export function logCall(tool: string, series: string): void {
  console.log(`mcp ${series} ${tool}`);
}

export function start(env: NodeJS.ProcessEnv): http.Server {
  const url = env.INE_MCP_URL;
  if (!url) throw new Error('INE_MCP_URL no definida');
  const opts = { url, log: logCall };
  const server = createApp(opts).listen(portOf(env));
  void warmUp(opts);
  return server;
}
