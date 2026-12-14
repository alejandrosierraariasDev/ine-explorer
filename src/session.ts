import { post, type McpOptions } from './mcp.js';

const INIT = { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'ine-explorer', version: '0.1.0' } };

/** Handshake MCP: `initialize`, guarda `mcp-session-id` y envía `notifications/initialized`. */
export async function connect(opts: McpOptions): Promise<McpOptions> {
  const init = await post(opts, { jsonrpc: '2.0', id: 0, method: 'initialize', params: INIT });
  await init.body?.cancel();
  if (!init.ok) throw new Error(`MCP respondió ${init.status}`);
  const sid = init.headers.get('mcp-session-id');
  const withSession = sid === null ? opts : { ...opts, headers: { ...opts.headers, 'mcp-session-id': sid } };
  const note = await post(withSession, { jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
  await note.body?.cancel();
  if (!note.ok) throw new Error(`MCP respondió ${note.status}`);
  return withSession;
}
