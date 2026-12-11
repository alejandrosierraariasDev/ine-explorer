import http from 'node:http';
import { compute, sentence } from './compute.js';
import { fetchSeries, SERIES, type McpOptions } from './mcp.js';
import { renderPage } from './render.js';
import { connect } from './session.js';

const FALLBACK = 'No se han podido obtener los datos del INE en este momento.';

export async function buildPhrase(opts: McpOptions): Promise<string> {
  try {
    const conn = await connect(opts);
    const ipc = await fetchSeries(conn, SERIES.ipc);
    const salarios = await fetchSeries(conn, SERIES.salarios);
    const r = compute(salarios, ipc);
    return r ? sentence(r) : FALLBACK;
  } catch {
    return FALLBACK;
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
    void buildPhrase(opts).then((phrase) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(renderPage(phrase));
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
