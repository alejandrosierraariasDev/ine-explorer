import http from 'node:http';
import { compute, sentence } from './compute.js';
import { fetchSeriesWithSource, SERIES, type McpOptions } from './mcp.js';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';
import { renderPage, renderSources } from './render.js';
import { connect } from './session.js';

const FALLBACK = 'No se han podido obtener los datos del INE en este momento.';

export interface Page {
  phrase: string;
  chart: string;
  sources?: string;
}

export async function buildPage(opts: McpOptions): Promise<Page> {
  try {
    const conn = await connect(opts);
    const ipcRes = await fetchSeriesWithSource(conn, SERIES.ipc);
    const salRes = await fetchSeriesWithSource(conn, SERIES.salarios);
    const ipc = ipcRes.years;
    const salarios = salRes.years;
    const r = compute(salarios, ipc);
    const data = chartData(ipc, salarios);
    const sources = data ? renderSources([ipcRes.source, salRes.source]) : '';
    return { phrase: r ? sentence(r) : FALLBACK, chart: data ? renderChart(data) : '', sources };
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
    void buildPage(opts).then(({ phrase, chart, sources }) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(renderPage(phrase, chart, sources));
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
