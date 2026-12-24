import type { Fetcher } from '../src/mcp.js';

// FACT-62: doble del MCP del INE para la renta neta media por persona (ECV, tabla 9947) y la tasa de paro (EPA, tabla
// 65334, trimestral) de las 17 comunidades autónomas, Ceuta y Melilla. Las respuestas tienen la forma de las del MCP
// real (misma envoltura JSON-RPC, mismos nombres e identificadores de operaciones, tablas, grupos y valores), pero las
// cifras son DATOS DE PRUEBA: renta de 2021 a 2023 y paro (cuatro trimestres por año) de 2021 a 2022.
// Como el servidor real, exige sesión y los 5 pasos en orden y rechaza en el paso 5 los ids que no devolvió el paso 4.

export const TOOLS = ['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data'];

/** Los 19 territorios con el id y el nombre que da el INE (FK_Variable 70). */
export const CCAA: ReadonlyArray<[number, string]> = [
  [8997, 'Andalucía'], [8998, 'Aragón'], [8999, 'Asturias, Principado de'], [9000, 'Balears, Illes'], [9001, 'Canarias'],
  [9002, 'Cantabria'], [9003, 'Castilla y León'], [9004, 'Castilla - La Mancha'], [9005, 'Cataluña'], [9006, 'Comunitat Valenciana'],
  [9007, 'Extremadura'], [9008, 'Galicia'], [9009, 'Madrid, Comunidad de'], [9010, 'Murcia, Región de'], [9011, 'Navarra, Comunidad Foral de'],
  [9012, 'País Vasco'], [9013, 'Rioja, La'], [9015, 'Ceuta'], [8995, 'Melilla'],
];

/** Valor de prueba de un territorio (posición en CCAA) y año; para el paro, también el trimestre (1-4). */
export type Valores = { renta: (i: number, anyo: number) => unknown; paro: (i: number, anyo: number, q: number) => unknown };

/** Renta de prueba: 10 000 € + 500 € por posición + 100 € por año desde 2021. */
export const rentaDe = (i: number, anyo: number): number => 10000 + i * 500 + (anyo - 2021) * 100;
/** Media anual de prueba del paro: 5 % + 1 punto por posición + 0,5 por año desde 2021 (los trimestres varían ±0,3). */
export const paroDe = (i: number, anyo: number): number => 5 + i + (anyo - 2021) / 2;
const TRIMESTRE = [-0.3, -0.1, 0.1, 0.3];

export const VALORES: Valores = { renta: rentaDe, paro: (i, anyo, q) => paroDe(i, anyo) + (TRIMESTRE[q - 1] as number) };
export const RENTA_ANIOS = [2021, 2022, 2023];
export const PARO_ANIOS = [2021, 2022];

const OPERATIONS = [
  { Id: 155, Cod_IOE: '30453', Nombre: 'Encuesta de Condiciones de Vida (ECV)', Codigo: 'ECV' },
  { Id: 293, Cod_IOE: '30308', Nombre: 'Encuesta de Población Activa (EPA)', Codigo: 'EPA' },
  { Id: 205, Cod_IOE: '30310', Nombre: 'Flujos de la Población Activa', Codigo: 'EFPA' },
];
const table = (Id: number, FK_Periodicidad: number, Nombre: string): Record<string, unknown> => ({ Id, Nombre, Codigo: '', FK_Periodicidad, Anyo_Periodo_ini: '2008' });
const TABLES: Record<string, unknown[]> = {
  '155': [table(49145, 12, 'Renta por persona y unidad consumo por comunidades autónomas'), table(9947, 12, 'Renta por persona y unidad consumo por comunidades autónomas')],
  '293': [table(14506, 3, 'Tasas de paro por distintos grupos de edad, sexo y comunidad autónoma'), table(74999, 12, 'Tasas de paro por distintos grupos de edad, sexo y comunidad autónoma'), table(65334, 3, 'Tasas de paro por distintos grupos de edad, sexo y comunidad autónoma')],
};
const GROUPS: Record<string, Array<{ Id: number; Nombre: string }>> = {
  '9947': [{ Id: 70188, Nombre: 'Comunidades y Ciudades Autónomas' }, { Id: 70189, Nombre: 'Renta anual neta media por persona y por unidad de consumo' }],
  '65334': [{ Id: 133219, Nombre: 'Sexo' }, { Id: 133220, Nombre: 'Comunidades y Ciudades Autónomas' }, { Id: 133221, Nombre: 'Edad' }],
};
type V = { Id: number; FK_Variable: number; Nombre: string };
const TERRITORIOS: V[] = [{ Id: 16473, FK_Variable: 349, Nombre: 'Total Nacional' }, ...CCAA.map(([Id, Nombre]) => ({ Id, FK_Variable: 70, Nombre }))];
const VALUES: Record<string, V[]> = {
  '70188': TERRITORIOS,
  '133220': TERRITORIOS,
  '70189': [{ Id: 284048, FK_Variable: 482, Nombre: 'Renta neta media por persona' }, { Id: 284049, FK_Variable: 482, Nombre: 'Renta neta media por unidad de consumo' }],
  '133219': [{ Id: 452, FK_Variable: 18, Nombre: 'Hombres' }, { Id: 454, FK_Variable: 18, Nombre: 'Ambos sexos' }],
  '133221': [{ Id: 15668, FK_Variable: 356, Nombre: 'Total' }, { Id: 15669, FK_Variable: 356, Nombre: 'De 16 a 19 años' }],
};

/** ¿Cumple el valor las consultas del paso 4 (todas las palabras de alguna, sin mayúsculas)? */
const matches = (v: V, queries: unknown): boolean =>
  !Array.isArray(queries) || queries.some((q) => String(q).toLowerCase().split(/\s+/).every((w) => v.Nombre.toLowerCase().includes(w)));

const ROMANOS = ['I', 'II', 'III', 'IV'];

function rentaSerie(i: number, valores: Valores): Record<string, unknown> {
  const nombre = (CCAA[i] as [number, string])[1];
  const Data = [...RENTA_ANIOS].reverse().map((Anyo) => ({ Fecha: `${Anyo}-01-01T00:00:00.000+01:00`, Periodo: { Codigo: '01', Nombre: 'A' }, Anyo, Valor: valores.renta(i, Anyo) }));
  return { COD: `ECV${3900 + i}`, Nombre: `${nombre}. Renta neta media por persona. Total. Base 2013. `, Unidad: { Nombre: 'Euros', Abrev: '€' }, Data };
}

function paroSerie(i: number, valores: Valores): Record<string, unknown> {
  const nombre = (CCAA[i] as [number, string])[1];
  const Data = [...PARO_ANIOS].reverse().flatMap((Anyo) => [4, 3, 2, 1].map((q) => ({ Periodo: { Codigo: ROMANOS[q - 1], Nombre: `T${q}` }, Anyo, Valor: valores.paro(i, Anyo, q) })));
  return { COD: `EPA${452440 + i}`, Nombre: `Tasa de paro de la población. Ambos sexos. ${nombre}. Total. `, Unidad: { Nombre: 'Tasas', Abrev: null }, Data };
}

type Args = Record<string, unknown>;
type Session = { step: number; tv: Set<string> };

function step1(): unknown {
  return { total_operations: OPERATIONS.length, operations: OPERATIONS };
}
function step2(a: Args): unknown {
  const ops = a.operations as Array<{ operation_id: string }>;
  return { total_operations_queried: ops.length, results_by_operation: ops.map((o) => ({ operation_id: o.operation_id, truncated: false, tables: TABLES[o.operation_id] ?? [] })) };
}
function step3(a: Args): unknown {
  const reqs = a.requests as Array<{ table_id: string }>;
  return { total_requests: reqs.length, results_by_table: reqs.map((r) => ({ table_id: r.table_id, truncated: false, selected_variables: GROUPS[r.table_id] ?? [] })) };
}
function step4(a: Args, s: Session): unknown {
  const reqs = a.requests as Array<{ table_id: string; group_id: string; queries?: unknown }>;
  const results = reqs.map((r) => {
    const selected = (VALUES[r.group_id] ?? []).filter((v) => matches(v, r.queries));
    for (const v of selected) s.tv.add(`${v.FK_Variable}:${v.Id}`);
    return { table_id: r.table_id, group_id: r.group_id, queries: r.queries ?? null, truncated: false, selected_values: selected };
  });
  return { total_requests_processed: reqs.length, results };
}
function step5(a: Args, s: Session, valores: Valores): unknown {
  const reqs = a.requests as Array<{ table_id: string; tv: string[] }>;
  if (reqs.some((r) => r.tv.some((t) => !s.tv.has(t)))) throw new Error('tv con ids que no devolvió el paso 4');
  const results = reqs.map((r) => {
    const indices = CCAA.flatMap(([id], i) => (r.tv.includes(`70:${id}`) ? [i] : []));
    const series = indices.map((i) => (r.table_id === '9947' ? rentaSerie(i, valores) : paroSerie(i, valores)));
    const source = { table: { id: r.table_id, url: `https://www.ine.es/jaxiT3/Tabla.htm?t=${r.table_id}` }, applied_filters: r.tv };
    return { table_id: r.table_id, source, applied_filters: r.tv, total_observations: series.length, results: series };
  });
  return { total_requests_processed: reqs.length, results };
}

const json = (body: unknown, headers: Record<string, string> = {}): Response => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json', ...headers } });

const envelope = (id: number | undefined, body: unknown): unknown => {
  const text = JSON.stringify(body);
  return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: false, structuredContent: { result: text } } };
};

export interface RentaParoMcp {
  fetcher: Fetcher;
  /** Herramientas llamadas, en orden, con sus argumentos (`params`). */
  calls: Array<{ tool: string; params: Args }>;
  /** Cambia las cifras de las próximas descargas. */
  set: (v: Valores) => void;
  /** A partir de ahora, el MCP responde HTTP 500 (true) o vuelve a funcionar (false). */
  fail: (on: boolean) => void;
}

/** El doble en proceso: cada `initialize` abre una sesión nueva, con su propio orden de pasos. */
export function rentaParoMcp(initial: Valores = VALORES): RentaParoMcp {
  let valores = initial;
  let failing = false;
  const sessions = new Map<string, Session>();
  const calls: RentaParoMcp['calls'] = [];
  const handlers = [step1, step2, step3, step4, (a: Args, s: Session) => step5(a, s, valores)];
  const fetcher: Fetcher = (_url, init) => {
    if (failing) return Promise.resolve(new Response('boom', { status: 500 }));
    const body = JSON.parse(init?.body as string) as { id?: number; method: string; params: { name: string; arguments: { params: Args } } };
    const sid = (init?.headers as Record<string, string>)['mcp-session-id'];
    if (body.method === 'initialize') {
      const id = `rp-${sessions.size + 1}`;
      sessions.set(id, { step: 0, tv: new Set() });
      return Promise.resolve(json({ jsonrpc: '2.0', id: body.id, result: {} }, { 'mcp-session-id': id }));
    }
    if (body.method === 'notifications/initialized') return Promise.resolve(new Response(null, { status: 202 }));
    const s = sessions.get(String(sid));
    const step = TOOLS.indexOf(body.params.name);
    if (s === undefined || step !== s.step) return Promise.resolve(new Response('bad', { status: 400 }));
    s.step += 1;
    calls.push({ tool: body.params.name, params: body.params.arguments.params });
    try {
      return Promise.resolve(json(envelope(body.id, (handlers[step] as (a: Args, s: Session) => unknown)(body.params.arguments.params, s))));
    } catch (e) {
      return Promise.resolve(json({ jsonrpc: '2.0', id: body.id, result: { content: [{ type: 'text', text: String(e) }], isError: true } }));
    }
  };
  return { fetcher, calls, set: (v) => (valores = v), fail: (on) => (failing = on) };
}
