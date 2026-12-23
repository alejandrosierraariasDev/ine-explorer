// MCP de prueba local: sirve las respuestas grabadas del MCP real (tests/fixtures), con su mismo protocolo. Las de la
// tasa de paro (EPA, tests/fixtures/epa-grabada) se eligen por los argumentos: «EPA» en el paso 1 o su operación o tabla.
import http from 'node:http';
import { readFileSync } from 'node:fs';

const TOOLS = ['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data'];
const fixture = (n, dir = '') => readFileSync(new URL(`../tests/fixtures/${dir}step${n}.json`, import.meta.url), 'utf8');
const EPA = { operation: '293', table: '14506' };

/** ¿Pide la llamada la tasa de paro (EPA)? */
function isEpa(params = {}) {
  if (params.queries?.includes('EPA')) return true;
  const ids = [...(params.operations ?? []).map((o) => o.operation_id), ...(params.requests ?? []).map((r) => r.table_id)];
  return ids.includes(EPA.operation) || ids.includes(EPA.table);
}

function reply(res, body, headers = {}) {
  res.writeHead(200, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

function handle(req, res, msg) {
  if (msg.method === 'initialize') return reply(res, { jsonrpc: '2.0', id: msg.id, result: {} }, { 'mcp-session-id': 'mock' });
  if (msg.method === 'notifications/initialized') return res.writeHead(202).end();
  const step = TOOLS.indexOf(msg.params?.name);
  if (step < 0) return res.writeHead(400).end();
  const text = fixture(step + 1, isEpa(msg.params?.arguments?.params) ? 'epa-grabada/' : '');
  return reply(res, { jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text }], isError: false, structuredContent: { result: text } } });
}

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => handle(req, res, JSON.parse(body || '{}')));
  })
  .listen(Number(process.env.PORT ?? 3000));
