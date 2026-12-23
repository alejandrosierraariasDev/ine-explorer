import { readFileSync } from 'node:fs';
import type { Fetcher } from '../src/mcp.js';
import type { Obs } from '../src/points.js';
import type { DataEntry } from '../src/source.js';
import type { GroupsResp, OperationsResp, TablesResp, ValuesResp } from '../src/steps.js';

export type Fixtures = [OperationsResp, TablesResp, GroupsResp, ValuesResp, { results: DataEntry[] }];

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
