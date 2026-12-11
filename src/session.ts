import { type McpOptions, type Step, type ToolInfo } from './mcp.js';

const PATTERNS: Record<Step, RegExp> = {
  operaciones: /operaci/i,
  tablas: /tabla/i,
  grupos: /grupo/i,
  valores: /valor/i,
  datos: /dato/i,
};

interface ListedTool {
  name?: unknown;
  inputSchema?: { properties?: Record<string, unknown> };
}

export function resolveTools(listed: unknown): Partial<Record<Step, ToolInfo>> {
  const list = (listed as { tools?: ListedTool[] } | undefined)?.tools;
  const out: Partial<Record<Step, ToolInfo>> = {};
  if (!Array.isArray(list)) return out;
  for (const step of Object.keys(PATTERNS) as Step[]) {
    const t = list.find((x) => typeof x.name === 'string' && PATTERNS[step].test(x.name));
    if (t !== undefined) out[step] = { name: String(t.name), props: Object.keys(t.inputSchema?.properties ?? {}) };
  }
  return out;
}

async function rpc(opts: McpOptions, method: string, id?: number): Promise<Response> {
  const body: Record<string, unknown> = { jsonrpc: '2.0', method, params: {} };
  if (id !== undefined) body.id = id;
  if (method === 'initialize') {
    body.params = { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ine-explorer', version: '0.1.0' } };
  }
  return (opts.fetcher ?? fetch)(opts.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...opts.headers },
    body: JSON.stringify(body),
  });
}

/** Handshake MCP y descubrimiento de herramientas; cualquier fallo deja las opciones por defecto. */
export async function connect(opts: McpOptions): Promise<McpOptions> {
  try {
    const init = await rpc(opts, 'initialize', 0);
    const sid = init.headers.get('mcp-session-id');
    const withSession = sid === null ? opts : { ...opts, headers: { ...opts.headers, 'mcp-session-id': sid } };
    await rpc(withSession, 'notifications/initialized').catch(() => undefined);
    const listed = await listTools(withSession);
    return { ...withSession, tools: resolveTools(listed) };
  } catch {
    return opts;
  }
}

async function listTools(opts: McpOptions): Promise<unknown> {
  const quiet = { ...opts, log: undefined };
  try {
    const res = await rpc(quiet, 'tools/list', 1);
    const text = (await res.text()).trim();
    const json = text.startsWith('{') ? text : (text.split('\n').find((l) => l.startsWith('data:')) ?? '').slice(5);
    return (JSON.parse(json) as { result?: unknown }).result;
  } catch {
    return undefined;
  }
}
