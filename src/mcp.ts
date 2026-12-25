export type Fetcher = typeof fetch;
export type CallLog = (tool: string, series: string) => void;

export interface McpOptions {
  url: string;
  fetcher?: Fetcher;
  log?: CallLog;
  /** Cabeceras extra (p. ej. sesión MCP). */
  headers?: Record<string, string>;
  /** Tiempo máximo por petición (ms); por defecto 20 s. */
  timeoutMs?: number;
}

export function parseBody(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const line = trimmed.split('\n').find((l) => l.startsWith('data:'));
  if (line === undefined) throw new Error('Respuesta MCP no válida');
  return JSON.parse(line.slice(5));
}

interface ToolResult {
  isError?: boolean;
  structuredContent?: { result?: unknown };
  content?: Array<{ text?: unknown }>;
}

/** El primer bloque de texto de `content` (el contenido canónico de una herramienta MCP). */
function contentText(result: ToolResult): string | undefined {
  const block = result.content?.find((c) => typeof c.text === 'string');
  return block === undefined ? undefined : String(block.text);
}

/** Texto de la respuesta: el de `content` o, si no lo trae, `structuredContent.result` (si es texto). */
function textOf(result: ToolResult): string | undefined {
  const structured = result.structuredContent?.result;
  return contentText(result) ?? (typeof structured === 'string' ? structured : undefined);
}

/**
 * Cuerpo JSON de una respuesta de herramienta: el texto de `content` (el que el MCP exige siempre, con los datos tal
 * cual los manda la fuente, nulos incluidos) y, si no lo trae, `structuredContent.result` (texto JSON u objeto).
 */
export function unwrap(msg: unknown): unknown {
  const m = msg as { error?: { message?: string }; result?: ToolResult };
  if (m.error) throw new Error(m.error.message ?? 'Error MCP');
  const result = m.result ?? {};
  const text = textOf(result);
  if (result.isError === true) throw new Error(text ?? 'Error MCP');
  return text === undefined ? structuredBody(result) : JSON.parse(text);
}

/** `structuredContent.result` como objeto, cuando la respuesta no trae texto. */
function structuredBody(result: ToolResult): unknown {
  const structured = result.structuredContent?.result;
  if (structured !== null && typeof structured === 'object') return structured;
  throw new Error('Respuesta MCP sin contenido');
}

let nextId = 1;

export const DEFAULT_TIMEOUT_MS = 20000;

/** POST JSON-RPC al MCP (Streamable HTTP). */
export function post(opts: McpOptions, body: Record<string, unknown>): Promise<Response> {
  return (opts.fetcher ?? fetch)(opts.url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...opts.headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
  });
}

/** Mensaje de la respuesta con el id pedido (en SSE puede haber varios eventos). */
export function messageFor(text: string, id: number): unknown {
  const lines = text.split('\n').filter((l) => l.startsWith('data:'));
  for (const l of lines) {
    const msg = JSON.parse(l.slice(5)) as { id?: number };
    if (msg.id === id) return msg;
  }
  return parseBody(text);
}

export function notNull<T>(x: T | undefined | null): T {
  if (x === undefined || x === null) throw new Error('Respuesta MCP incompleta');
  return x;
}

/** Llama a una herramienta; todos los argumentos van dentro de `params`. */
export async function callTool(opts: McpOptions, name: string, params: Record<string, unknown>, series: string): Promise<unknown> {
  opts.log?.(name, series);
  const id = nextId++;
  const body = { jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: { params } } };
  const res = await post(opts, body);
  if (!res.ok) throw new Error(`MCP respondió ${res.status}`);
  return unwrap(messageFor(await res.text(), id));
}
