// MCP de prueba local con el mismo protocolo que el MCP real (Streamable HTTP, JSON-RPC 2.0, `tools/call` con
// `arguments.params` y resultado en texto + `structuredContent.result`). Sirve dos flujos de 5 pasos:
// - IPC y coste salarial: respuestas grabadas del MCP real (tests/fixtures/step1..5.json).
// - Renta (ECV, tabla 9947) y paro (EPA, tabla 65334) por comunidad autónoma: DATOS DE PRUEBA, no cifras del INE
//   (tests/fixtures/rp-step1..5.json, generadas con el doble tests/renta-paro-mcp.ts: renta 2021-2023, paro 2021-2022).
// El flujo de cada llamada se elige por sus argumentos.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TOOLS = ['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data'];
const RP_OPERATIONS = ['155', '293'];
const RP_TABLES = ['9947', '65334'];
const fixture = (name) => readFileSync(new URL(`../tests/fixtures/${name}.json`, import.meta.url), 'utf8');

/** ¿Es una llamada del flujo de renta y paro? Paso 1 por sus términos; pasos 2-5 por operación o tabla. */
export function isRentaParo(step, params = {}) {
  if (step === 0) return (params.queries ?? []).some((q) => q === 'ECV' || q === 'EPA');
  const items = [...(params.operations ?? []), ...(params.requests ?? [])];
  return items.some((r) => RP_OPERATIONS.includes(String(r.operation_id)) || RP_TABLES.includes(String(r.table_id)));
}

/** Nombre del fichero con la respuesta de una herramienta y sus argumentos; undefined si no es una herramienta. */
export function fixtureOf(tool, params) {
  const step = TOOLS.indexOf(tool);
  if (step < 0) return undefined;
  return `${isRentaParo(step, params) ? 'rp-step' : 'step'}${step + 1}`;
}

function reply(res, body, headers = {}) {
  res.writeHead(200, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

export function handle(res, msg) {
  if (msg.method === 'initialize') return reply(res, { jsonrpc: '2.0', id: msg.id, result: {} }, { 'mcp-session-id': 'mock' });
  if (msg.method === 'notifications/initialized') return res.writeHead(202).end();
  const name = fixtureOf(msg.params?.name, msg.params?.arguments?.params);
  if (name === undefined) return res.writeHead(400).end();
  const text = fixture(name);
  return reply(res, { jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text }], isError: false, structuredContent: { result: text } } });
}

export function createMock() {
  return http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => handle(res, JSON.parse(body || '{}')));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) createMock().listen(Number(process.env.PORT ?? 3000));
