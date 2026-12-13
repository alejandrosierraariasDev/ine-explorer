// MCP de prueba local: sirve las respuestas grabadas del MCP real (tests/fixtures), con su mismo protocolo.
import http from 'node:http';
import { readFileSync } from 'node:fs';

const TOOLS = ['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data'];
const fixture = (n) => readFileSync(new URL(`../tests/fixtures/step${n}.json`, import.meta.url), 'utf8');

function reply(res, body, headers = {}) {
  res.writeHead(200, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

function handle(req, res, msg) {
  if (msg.method === 'initialize') return reply(res, { jsonrpc: '2.0', id: msg.id, result: {} }, { 'mcp-session-id': 'mock' });
  if (msg.method === 'notifications/initialized') return res.writeHead(202).end();
  const step = TOOLS.indexOf(msg.params?.name);
  if (step < 0) return res.writeHead(400).end();
  const text = fixture(step + 1);
  return reply(res, { jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text }], isError: false, structuredContent: { result: text } } });
}

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => handle(req, res, JSON.parse(body || '{}')));
  })
  .listen(Number(process.env.PORT ?? 3000));
