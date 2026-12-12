import { extractSeriesWithPeriods } from './pick.js';
import { idOf, listOf, type YearMap } from './points.js';
import { bestItem, MATCHERS, type Matcher } from './select.js';

export type Fetcher = typeof fetch;
export type CallLog = (tool: string, series: string) => void;

export interface McpOptions {
  url: string;
  fetcher?: Fetcher;
  log?: CallLog;
  /** Cabeceras extra (p. ej. sesión MCP). */
  headers?: Record<string, string>;
  /** Nombres reales de las herramientas, por paso. */
  tools?: Partial<Record<Step, ToolInfo>>;
}

export type Step = 'operaciones' | 'tablas' | 'grupos' | 'valores' | 'datos';
export interface ToolInfo {
  name: string;
  props?: string[];
  /** Esquema de cada propiedad (inputSchema.properties de tools/list). */
  schema?: Record<string, unknown>;
}
type Ctx = Record<string, string | undefined>;

export function parseBody(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const line = trimmed.split('\n').find((l) => l.startsWith('data:'));
  if (line === undefined) throw new Error('Respuesta MCP no válida');
  return JSON.parse(line.slice(5));
}

function unwrap(msg: unknown): unknown {
  const m = msg as { error?: { message?: string }; result?: Record<string, unknown> };
  if (m.error) throw new Error(m.error.message ?? 'Error MCP');
  const result = m.result ?? {};
  if (result.structuredContent !== undefined) return result.structuredContent;
  const content = result.content;
  const text = Array.isArray(content) ? (content[0] as { text?: unknown } | undefined)?.text : undefined;
  if (typeof text !== 'string') return result;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

let nextId = 1;

export const TOOLS = ['ine_operaciones', 'ine_tablas', 'ine_grupos', 'ine_valores', 'ine_datos'] as const;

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
  });
}

export async function callTool(
  opts: McpOptions,
  name: string,
  args: Record<string, unknown>,
  series: string,
): Promise<unknown> {
  opts.log?.(name, series);
  const res = await post(opts, { jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name, arguments: args } });
  if (!res.ok) throw new Error(`MCP respondió ${res.status}`);
  return unwrap(parseBody(await res.text()));
}

export interface SeriesSpec {
  key: string;
  query: string;
  matcher: Matcher;
}

/** Pasos de navegación: cada uno deja en `next` el id elegido para los siguientes. */
const STEPS: Array<{ step: Step; keys: string[]; next: string }> = [
  { step: 'operaciones', keys: ['busqueda'], next: 'operacion' },
  { step: 'tablas', keys: ['operacion'], next: 'tabla' },
];
const GRUPO = /grupo|variable/i;
const VALOR = /valor|value/i;
const ALIASES: Record<string, RegExp> = {
  busqueda: /busca|query|texto|nombre|search/i,
  operacion: /operaci/i,
  tabla: /tabla/i,
  grupo: GRUPO,
  valor: VALOR,
};

/** Argumentos de un paso; si se conocen las propiedades de la herramienta, se adaptan a ellas. */
export function buildArgs(keys: string[], ctx: Ctx, props?: string[]): Record<string, unknown> {
  if (!props || props.length === 0) return Object.fromEntries(keys.map((k) => [k, ctx[k]]));
  const out: Record<string, unknown> = {};
  for (const p of props) {
    const k = keys.find((key) => ALIASES[key]?.test(p));
    if (k !== undefined) out[p] = ctx[k];
  }
  return out;
}

async function runStep(opts: McpOptions, step: Step, keys: string[], ctx: Ctx, series: string): Promise<unknown> {
  const info = opts.tools?.[step];
  return callTool(opts, info?.name ?? `ine_${step}`, buildArgs(keys, ctx, info?.props), series);
}

export interface SeriesSource {
  operation: string;
  table: string;
  tableUrl: string;
  filters: Array<{ group: string; value: string }>;
  lastByYear: Map<number, string>;
}

export interface SeriesResult {
  map: YearMap;
  source: SeriesSource;
}

const NAME_KEYS = ['Nombre', 'nombre', 'Name', 'name'];
const URL_KEYS = ['Url', 'URL', 'url'];
const INE_URL = /^https?:\/\/([a-z0-9-]+\.)*ine\.es(\/|$)/i;
const TABLE_PAGE = 'https://www.ine.es/jaxiT3/Tabla.htm?t=';

export function nameOf(item: Record<string, unknown> | undefined): string {
  return String(NAME_KEYS.map((k) => item?.[k]).find((v) => typeof v === 'string') ?? '');
}

/** Enlace público de la tabla: el que da el MCP si es de ine.es; si no, el construido con su id. */
export function tableUrlOf(item: Record<string, unknown> | undefined, id: string | undefined): string {
  const given = String(URL_KEYS.map((k) => item?.[k]).find((v) => typeof v === 'string'));
  return INE_URL.test(given) ? given : TABLE_PAGE + encodeURIComponent(id ?? '');
}

/** Par grupo–valor elegido: ids para el MCP y nombres para mostrar. */
export interface Pair {
  grupoId: string;
  valorId: string;
  group: string;
  value: string;
}

export interface Chosen {
  /** Todos los pares elegidos: los que se envían y los que se muestran. */
  pairs: Pair[];
  /** Par del grupo que mejor encaja, por si la herramienta solo admite uno. */
  main?: Pair;
}

/** Grupos de la tabla y, para cada uno, el valor que encaja con la serie. */
async function chooseFilters(opts: McpOptions, ctx: Ctx, spec: SeriesSpec): Promise<Chosen> {
  const groups = await runStep(opts, 'grupos', ['tabla'], ctx, spec.key);
  const entries = await Promise.all(
    listOf(groups).map(async (g) => {
      const item = g as Record<string, unknown>;
      const id = idOf(item);
      if (id === undefined) return undefined;
      const values = await runStep(opts, 'valores', ['tabla', 'grupo'], { ...ctx, grupo: id }, spec.key);
      return { id, item, value: bestItem(values, spec.matcher) };
    }),
  );
  const pairs = entries.flatMap((e): Pair[] =>
    e?.value === undefined
      ? []
      : [{ grupoId: e.id, valorId: e.value.id, group: nameOf(e.item), value: nameOf(e.value.item) }],
  );
  const mainGroup = bestItem(groups, spec.matcher);
  return { pairs, main: pairs.find((p) => p.grupoId === mainGroup?.id) };
}

const LIST_PROP = /filtro|filters|tv|valores|selecci/i;
interface ListProp {
  name: string;
  items: { type?: unknown; properties?: Record<string, unknown> };
}

/** Propiedad de tipo lista donde la herramienta admite varios filtros. */
export function listPropOf(schema: Record<string, unknown> | undefined): ListProp | undefined {
  for (const [name, v] of Object.entries(schema ?? {})) {
    const def = v as { type?: unknown; items?: ListProp['items'] } | null;
    if (LIST_PROP.test(name) && def?.type === 'array') return { name, items: def.items ?? {} };
  }
  return undefined;
}

/** Un par con la forma que pide `items`: «grupo:valor» (tv del INE) u objeto con sus claves. */
export function encodePair(p: Pair, items: ListProp['items']): unknown {
  if (items.type === 'string') return `${p.grupoId}:${p.valorId}`;
  const keys = Object.keys(items.properties ?? {});
  const g = keys.find((k) => GRUPO.test(k)) ?? 'grupo';
  const v = keys.find((k) => VALOR.test(k)) ?? 'valor';
  return { [g]: p.grupoId, [v]: p.valorId };
}

/** Argumentos de ine_datos con TODOS los pares elegidos. */
export function datosArgs(ctx: Ctx, chosen: Chosen, info?: ToolInfo): Record<string, unknown> {
  const props = info?.props ?? [];
  const base = buildArgs(['operacion', 'tabla'], ctx, props);
  const list = props.length === 0 ? { name: 'filtros', items: {} } : listPropOf(info?.schema);
  if (list !== undefined) return { ...base, [list.name]: chosen.pairs.map((p) => encodePair(p, list.items)) };
  const one = { ...ctx, grupo: chosen.main?.grupoId, valor: chosen.main?.valorId };
  return buildArgs(['operacion', 'tabla', 'grupo', 'valor'], one, props);
}

/** Recorre operación → tablas → grupos → valores → datos para una serie, con su fuente. */
export async function fetchSeriesWithSource(opts: McpOptions, spec: SeriesSpec): Promise<SeriesResult> {
  const ctx: Ctx = { busqueda: spec.query };
  const items: Record<string, Record<string, unknown> | undefined> = {};
  for (const { step, keys, next } of STEPS) {
    const best = bestItem(await runStep(opts, step, keys, ctx, spec.key), spec.matcher);
    ctx[next] = best?.id;
    items[next] = best?.item;
  }
  const chosen = await chooseFilters(opts, ctx, spec);
  const info = opts.tools?.datos;
  const out = await callTool(opts, info?.name ?? 'ine_datos', datosArgs(ctx, chosen, info), spec.key);
  const required = chosen.pairs.map((p) => p.value);
  const { map, lastByYear } = extractSeriesWithPeriods(out, spec.matcher, required);
  const source: SeriesSource = {
    operation: nameOf(items.operacion),
    table: nameOf(items.tabla),
    tableUrl: tableUrlOf(items.tabla, ctx.tabla),
    filters: chosen.pairs.map(({ group, value }) => ({ group, value })),
    lastByYear,
  };
  return { map, source };
}

export async function fetchSeries(opts: McpOptions, spec: SeriesSpec): Promise<YearMap> {
  return (await fetchSeriesWithSource(opts, spec)).map;
}

export const SERIES: Record<'ipc' | 'salarios', SeriesSpec> = {
  ipc: { key: 'ipc', query: 'Índice de Precios de Consumo general nacional media anual', matcher: MATCHERS.ipc },
  salarios: {
    key: 'salarios',
    query: 'Encuesta Anual de Estructura Salarial ganancia media anual por trabajador total nacional',
    matcher: MATCHERS.salarios,
  },
};
