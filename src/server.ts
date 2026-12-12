import http from 'node:http';
import { compute, sentence } from './compute.js';
import { fetchSeriesWithSource, SERIES, type McpOptions } from './mcp.js';
import { chartData } from './chart.js';
import { renderChart, renderSources } from './chart.render.js';
import { renderPage } from './render.js';
import { connect } from './session.js';

const FALLBACK = 'No se han podido obtener los datos del INE en este momento.';

export interface Page {
  phrase: string;
  chart: string;
}

export async function buildPage(opts: McpOptions): Promise<Page> {
  try {
    const conn = await connect(opts);
    const ipc = await fetchSeriesWithSource(conn, SERIES.ipc);
    const salarios = await fetchSeriesWithSource(conn, SERIES.salarios);
    const r = compute(salarios.map, ipc.map);
    const data = chartData(ipc.map, salarios.map);
    const chart = data ? renderChart(data) + renderSources(data, [ipc.source, salarios.source]) : '';
    return { phrase: r ? sentence(r) : FALLBACK, chart };
  } catch {
    return { phrase: FALLBACK, chart: '' };
  }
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
  return createApp({ url, log: logCall }).listen(portOf(env));
}
