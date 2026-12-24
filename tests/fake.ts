import { readFileSync } from 'node:fs';
import type { Fetcher } from '../src/mcp.js';
import type { Obs } from '../src/points.js';
import type { GroupsResp, OperationsResp, TablesResp, ValuesResp } from '../src/steps.js';
import { epaFixtures as ocupadosFixtures } from './fake-epa.js';
import type { Fixtures } from './fixtures-type.js';

export type { Fixtures } from './fixtures-type.js';

const load = (n: number): unknown => JSON.parse(readFileSync(new URL(`./fixtures/step${n}.json`, import.meta.url), 'utf8'));

/** Respuestas grabadas del MCP real; los tests las modifican para simular otras respuestas. */
export function fixtures(): Fixtures {
  return [1, 2, 3, 4, 5].map(load) as Fixtures;
}

/**
 * Las mismas respuestas con la serie larga real en el paso 5: las 100 últimas observaciones de cada tabla (el IPC
 * mensual hasta noviembre de 2026 y el coste salarial trimestral hasta el tercer trimestre de 2026), tal como las
 * daba el INE el 18-12-2026. Con ellas la portada muestra 2018–2026, como la publicada.
 */
export function longFixtures(): Fixtures {
  const fx = fixtures();
  fx[4] = JSON.parse(readFileSync(new URL('./fixtures/serie-larga/step5.json', import.meta.url), 'utf8')) as Fixtures[4];
  return fx;
}

/** Fecha de la observación más reciente del coste salarial en la serie larga: el tercer trimestre de 2026. */
export const THIRD_QUARTER_2026 = '2026-07-01T00:00:00.000+02:00';

/**
 * La serie larga sin esa observación (2345,02 €), es decir, con los datos que publicaba el INE cuando se escribió
 * la especificación (portada del 16-12-2026): con ellos la cifra clave es «+1,7 %».
 */
export function upToSecondQuarter(): Fixtures {
  const fx = longFixtures();
  const wages = fx[4].results[1]?.results[0] as { Data: Array<{ Fecha: string; Valor: number }> } | undefined;
  if (wages?.Data[0]?.Fecha !== THIRD_QUARTER_2026) throw new Error('la serie larga ya no empieza en el tercer trimestre de 2026');
  wages.Data = wages.Data.slice(1);
  return fx;
}

/** Respuestas del MCP para la tasa de paro (EPA) con las formas grabadas: 19 comunidades, el total nacional y 16 trimestres. */
export type EpaFixtures = [OperationsResp, TablesResp, GroupsResp, ValuesResp, { results: Array<{ table_id: string; results: Array<{ Nombre: string; Data: Obs[] }> }> }];

const loadEpa = (n: number): unknown => JSON.parse(readFileSync(new URL(`./fixtures/epa/step${n}.json`, import.meta.url), 'utf8'));

export function epaFixtures(): EpaFixtures {
  return [1, 2, 3, 4, 5].map(loadEpa) as EpaFixtures;
}

export const TOOLS = [
  'ine_select_operation',
  'ine_select_multiple_tables',
  'ine_select_multiple_table_groups',
  'ine_select_multiple_values',
  'ine_select_multiple_table_data',
];
export const SID = 'sid-1';

export interface Fake {
  fetcher: Fetcher;
  calls: string[];
  args: Array<Record<string, unknown>>;
  methods: string[];
}

const json = (body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } });

const envelope = (id: number, body: unknown): unknown => {
  const text = JSON.stringify(body);
  return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: false, structuredContent: { result: text } } };
};

/** Doble del MCP: exige sesión y los 5 pasos en orden, con `params`, como el servidor real. */
export function fakeMcp(getFixtures: () => Fixtures = fixtures): Fake {
  const calls: string[] = [];
  const args: Array<Record<string, unknown>> = [];
  const methods: string[] = [];
  const fetcher: Fetcher = (_url, init) => {
    const body = JSON.parse(init?.body as string) as { id?: number; method: string; params: { name: string; arguments: { params?: Record<string, unknown> } } };
    const headers = init?.headers as Record<string, string>;
    methods.push(body.method);
    if (body.method === 'initialize') calls.length = 0;
    if (body.method === 'initialize') return Promise.resolve(json({ jsonrpc: '2.0', id: body.id, result: {} }, { 'mcp-session-id': SID }));
    if (body.method === 'notifications/initialized') return Promise.resolve(new Response(null, { status: 202 }));
    const step = TOOLS.indexOf(body.params.name);
    const ok = headers['mcp-session-id'] === SID && step === calls.length && body.params.arguments.params !== undefined;
    if (!ok) return Promise.resolve(new Response('bad', { status: 400 }));
    calls.push(body.params.name);
    args.push(body.params.arguments.params ?? {});
    const out = getFixtures()[step];
    return Promise.resolve(json(envelope(Number(body.id), out)));
  };
  return { fetcher, calls, args, methods };
}

/** Doble del MCP para la tasa de paro (EPA): exige sesión y los 5 pasos en orden, como el servidor real. */
export function fakeEpaMcp(getFixtures: () => EpaFixtures = epaFixtures): Fake {
  return fakeMcp(getFixtures as unknown as () => Fixtures);
}

/** Operación y tabla de la tasa de paro en las respuestas grabadas del MCP real (tests/fixtures/epa-grabada). */
export const EPA_GRABADA = { operation: '293', table: '14506' };

const loadEpaGrabada = (n: number): unknown => JSON.parse(readFileSync(new URL(`./fixtures/epa-grabada/step${n}.json`, import.meta.url), 'utf8'));

interface EpaParams {
  queries?: string[];
  operations?: Array<{ operation_id?: string }>;
  requests?: Array<{ table_id?: string }>;
}

/** Operación y tabla de los ocupados por sector en el doble de `fake-epa.ts`. */
const OCUPADOS = { operation: '30', table: '4128' };

/** ¿Pide la llamada los ocupados por sector (EPA)? Por «ocupados» en el paso 1 o por su operación o su tabla en los demás. */
export function isOcupadosCall(params: EpaParams = {}): boolean {
  if (params.queries?.includes('ocupados') === true) return true;
  const ids = [...(params.operations ?? []).map((o) => o.operation_id), ...(params.requests ?? []).map((r) => r.table_id)];
  return ids.includes(OCUPADOS.operation) || ids.includes(OCUPADOS.table);
}

/** ¿Pide la llamada la tasa de paro (EPA)? Por «EPA» en el paso 1 o por su operación o su tabla en los demás. */
export function isEpaCall(params: EpaParams = {}): boolean {
  if (params.queries?.includes('EPA') === true) return !isOcupadosCall(params);
  const ids = [...(params.operations ?? []).map((o) => o.operation_id), ...(params.requests ?? []).map((r) => r.table_id)];
  return ids.includes(EPA_GRABADA.operation) || ids.includes(EPA_GRABADA.table);
}

/**
 * Doble del MCP para las pruebas que abren la portada en el navegador (su cuadrícula de calor pide «comparar
 * territorios» a la vez que el IPC se descarga): responde a cada herramienta con su respuesta, la de la tasa de paro
 * (EPA) con las grabadas del MCP real, la de los ocupados por sector con las de `fake-epa.ts` y las demás con `getFixtures`. No guarda estado entre llamadas, así que dos
 * descargas a la vez no se pisan.
 */
export function fakeMcpConParo(getFixtures: () => Fixtures = fixtures): Fetcher {
  return (_url, init) => {
    const body = JSON.parse(init?.body as string) as { id?: number; method: string; params?: { name?: string; arguments?: { params?: EpaParams } } };
    if (body.method === 'initialize') return Promise.resolve(json({ jsonrpc: '2.0', id: body.id, result: {} }, { 'mcp-session-id': SID }));
    if (body.method === 'notifications/initialized') return Promise.resolve(new Response(null, { status: 202 }));
    const step = TOOLS.indexOf(String(body.params?.name));
    if (step < 0) return Promise.resolve(new Response('bad', { status: 400 }));
    const params = body.params?.arguments?.params;
    const out = sessionFixtures(params, getFixtures)()[step];
    return Promise.resolve(json(envelope(Number(body.id), out)));
  };
}

const epaGrabada = (): Fixtures => [1, 2, 3, 4, 5].map(loadEpaGrabada) as Fixtures;

/** Operación y tablas de la renta y el paro por comunidad autónoma (doble de `renta-paro-mcp.ts`). */
const RENTA_PARO = { operation: '155', tables: ['9947', '65334'] };

/** ¿Pide la llamada la renta y el paro por comunidad? Por «ECV» en el paso 1 o por su operación o sus tablas en los demás. */
export function isRentaParoCall(params: EpaParams = {}): boolean {
  if (params.queries?.includes('ECV') === true) return true;
  const ids = [...(params.operations ?? []).map((o) => o.operation_id), ...(params.requests ?? []).map((r) => r.table_id)];
  return ids.some((id) => id === RENTA_PARO.operation || RENTA_PARO.tables.includes(String(id)));
}

const loadRentaParo = (n: number): unknown => JSON.parse(readFileSync(new URL(`./fixtures/rp-step${n}.json`, import.meta.url), 'utf8'));
/** Respuestas de prueba de la renta y el paro (las del doble `renta-paro-mcp.ts`, las mismas que sirve scripts/mock-mcp.mjs). */
export const rentaParoFixtures = (): Fixtures => [1, 2, 3, 4, 5].map(loadRentaParo) as Fixtures;

/** Respuestas de una sesión de `fakeIne` según lo que pide su paso 1. */
function sessionFixtures(params: EpaParams | undefined, getFixtures: () => Fixtures): () => Fixtures {
  if (isRentaParoCall(params)) return rentaParoFixtures;
  if (isOcupadosCall(params)) return () => ocupadosFixtures();
  return isEpaCall(params) ? epaGrabada : getFixtures;
}

/**
 * Envuelve un doble del MCP para que también sirva los ocupados por sector (EPA): cada `initialize` abre una sesión
 * propia y el paso 1 de cada sesión decide a dónde va: si busca los ocupados, a `epa`; si no (también la tasa de paro), a `inner`. Cada uno ve sus sesiones completas (también su
 * `initialize`), como si fuera el único cliente: así se cuentan las llamadas de la portada sin las de los ocupados.
 */
export function conEpa(inner: Fetcher, epa: Fake = fakeMcp(() => ocupadosFixtures())): Fetcher {
  let next = 0;
  const pending = new Map<string, string[]>();
  const routes = new Map<string, Fetcher>();
  /** Destino de la sesión: lo decide su primera llamada a una herramienta, que recibe antes lo que la sesión ya envió. */
  const route = (sid: string, args: unknown, url: Parameters<Fetcher>[0], headers: Record<string, string>): Fetcher => {
    const known = routes.get(sid);
    if (known !== undefined) return known;
    const target = isOcupadosCall((args as { params?: EpaParams } | undefined)?.params) ? epa.fetcher : inner;
    routes.set(sid, target);
    for (const earlier of pending.get(sid) ?? []) void target(url, { method: 'POST', headers, body: earlier }).catch(() => undefined);
    return target;
  };
  return (url, init) => {
    const raw = init?.body as string;
    const body = JSON.parse(raw) as { id?: number; method: string; params?: { arguments?: unknown } };
    const given = init?.headers as Record<string, string>;
    const sid = String(given['mcp-session-id']);
    if (body.method === 'initialize') {
      const id = `ine-${String(++next)}`;
      pending.set(id, [raw]);
      return Promise.resolve(json({ jsonrpc: '2.0', id: body.id, result: {} }, { 'mcp-session-id': id }));
    }
    if (!routes.has(sid) && body.method === 'notifications/initialized') {
      pending.get(sid)?.push(raw);
      return Promise.resolve(new Response(null, { status: 202 }));
    }
    const headers = { ...given, 'mcp-session-id': SID };
    return route(sid, body.params?.arguments, url, headers)(url, { ...init, headers });
  };
}

/** `conEpa` sobre un `fakeMcp(getFixtures)`, con los registros de las dos partes. */
export function fakeIneSplit(getFixtures: () => Fixtures = fixtures): { fetcher: Fetcher; ipc: Fake; epa: Fake } {
  const ipc = fakeMcp(getFixtures);
  const epa = fakeMcp(() => ocupadosFixtures());
  return { fetcher: conEpa(ipc.fetcher, epa), ipc, epa };
}

/**
 * Doble del INE completo, como el servidor real: cada `initialize` abre una sesión propia (las descargas pueden ir a la
 * vez) y el paso 1 de cada sesión decide sus respuestas: si busca los ocupados por sector, las de `fake-epa.ts`; si busca
 * la tasa de paro (EPA), las grabadas del MCP real; si no, las de `getFixtures`. Cada sesión exige los 5 pasos en orden, como `fakeMcp`.
 */
export function fakeIne(getFixtures: () => Fixtures = fixtures): Fetcher {
  let next = 0;
  const sessions = new Map<string, Fake>();
  return (url, init) => {
    const body = JSON.parse(init?.body as string) as { id?: number; method: string; params?: { arguments?: unknown } };
    const headers = init?.headers as Record<string, string>;
    if (body.method === 'initialize') return Promise.resolve(json({ jsonrpc: '2.0', id: body.id, result: {} }, { 'mcp-session-id': `ine-${String(++next)}` }));
    if (body.method === 'notifications/initialized') return Promise.resolve(new Response(null, { status: 202 }));
    const sid = String(headers['mcp-session-id']);
    let fake = sessions.get(sid);
    if (fake === undefined) {
      fake = fakeMcp(sessionFixtures((body.params?.arguments as { params?: EpaParams } | undefined)?.params, getFixtures));
      sessions.set(sid, fake);
    }
    return fake.fetcher(url, { ...init, headers: { ...headers, 'mcp-session-id': SID } });
  };
}
