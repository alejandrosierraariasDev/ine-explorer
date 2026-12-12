import { parseBody, post, type McpOptions, type Step, type ToolInfo } from './mcp.js';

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
    if (t === undefined) continue;
    const schema = t.inputSchema?.properties ?? {};
    out[step] = { name: String(t.name), props: Object.keys(schema), schema };
  }
  return out;
}

const INIT = { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ine-explorer', version: '0.1.0' } };

/** Petición JSON-RPC; sin `id` es una notificación (JSON omite el campo indefinido). */
function rpc(opts: McpOptions, method: string, id?: number, params: Record<string, unknown> = {}): Promise<Response> {
  return post(opts, { jsonrpc: '2.0', id, method, params });
}

/** Handshake MCP y descubrimiento de herramientas; cualquier fallo deja las opciones por defecto. */
export async function connect(opts: McpOptions): Promise<McpOptions> {
  try {
    const init = await rpc(opts, 'initialize', 0, INIT);
    const sid = init.headers.get('mcp-session-id');
    const withSession = sid === null ? opts : { ...opts, headers: { ...opts.headers, 'mcp-session-id': sid } };
    await rpc(withSession, 'notifications/initialized').catch(() => undefined);
    const listed = await listTools(withSession).catch(() => undefined);
    return { ...withSession, tools: resolveTools(listed) };
  } catch {
    return opts;
  }
}

async function listTools(opts: McpOptions): Promise<unknown> {
  const res = await rpc(opts, 'tools/list', 1);
  return (parseBody(await res.text()) as { result?: unknown }).result;
}
