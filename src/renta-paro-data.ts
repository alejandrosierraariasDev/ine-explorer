import { PARO, RENTA, type CruceSource } from './cruce.js';
import { dayOf } from './ipc-data.js';
import { callTool, notNull, type McpOptions } from './mcp.js';
import type { Obs } from './points.js';
import { codigoOf } from './paro-data.js';
import { connect } from './session.js';
import { findOperation, type GroupsResp, type Named, type OperationsResp, type Table, type TablesResp, type Value, type ValuesResp } from './steps.js';

/**
 * Capa de datos de la renta neta media por persona (ECV) y la tasa de paro (EPA) de las 17 comunidades autónomas,
 * Ceuta y Melilla: los 5 pasos del MCP del INE en una misma sesión, como src/ipc-data.ts. Nunca se inventa un dato:
 * si la respuesta no trae los 19 territorios con valores numéricos, se rechaza entera.
 */
const LABEL = 'renta+paro';
export const RP_QUERIES = ['encuesta de condiciones de vida', 'ECV', 'renta', 'encuesta de población activa', 'EPA', 'paro'];
/** Comunidades y ciudades autónomas que debe traer cada indicador. */
export const TERRITORIOS = 19;

export interface RpPlan {
  key: typeof RENTA | typeof PARO;
  operationId: string;
  code: string;
  operation: RegExp;
  tableId: string;
  table: RegExp;
  tableQueries: string[];
  periodicity: number;
  nult: number;
  nombre: string;
  unidad: string;
  fuente: string;
}

export const RP_PLANS: readonly RpPlan[] = [
  {
    key: RENTA,
    operationId: '155',
    code: 'ECV',
    operation: /Condiciones de Vida/i,
    tableId: '9947',
    table: /renta.*persona.*comunidad/i,
    tableQueries: ['renta por persona y unidad de consumo por comunidades autónomas', 'renta comunidades autónomas'],
    periodicity: 12,
    nult: 8,
    nombre: 'Renta neta media por persona',
    unidad: '€',
    fuente: 'INE – Encuesta de Condiciones de Vida',
  },
  {
    key: PARO,
    operationId: '293',
    code: 'EPA',
    operation: /^Encuesta de Población Activa/i,
    tableId: '65334',
    table: /tasas? de paro.*comunidad/i,
    tableQueries: ['tasas de paro por distintos grupos de edad sexo y comunidad autónoma', 'tasa de paro comunidad autónoma'],
    periodicity: 3,
    nult: 40,
    nombre: 'Tasa de paro (media anual)',
    unidad: '%',
    fuente: 'INE – Encuesta de Población Activa',
  },
];

/** Grupo de territorios (se piden todos sus valores) y valor que no es un territorio sino el total nacional. */
const TERRITORIO = /comunidad/i;
const NACIONAL = 'total nacional';

/** Valores a pedir por grupo (según su nombre) y los nombres del que se queda; en otro grupo, el total o el primero. */
const RP_GROUPS: ReadonlyArray<{ group: RegExp; queries: string[]; pick: string[] }> = [
  { group: /renta/i, queries: ['renta neta media por persona'], pick: ['renta neta media por persona'] },
  { group: /sexo/i, queries: ['ambos sexos'], pick: ['ambos sexos'] },
  { group: /edad/i, queries: ['total'], pick: ['total', 'todas las edades'] },
];
const DEFAULT_PICK = ['total'];

/** Lo elegido de una tabla en el paso 4: los territorios y el valor fijo de cada uno de los otros grupos. */
export interface RpChoice {
  territorios: Value[];
  fijos: Value[];
}

/** Una serie del paso 5. */
export interface RpSerie {
  Nombre?: string;
  Data?: Obs[];
}

export const rpStep1 = (o: McpOptions): Promise<OperationsResp> => callTool(o, 'ine_select_operation', { queries: RP_QUERIES }, LABEL) as Promise<OperationsResp>;

export const rpStep2 = (o: McpOptions, ids: string[]): Promise<TablesResp> =>
  callTool(o, 'ine_select_multiple_tables', { operations: RP_PLANS.map((p, i) => ({ operation_id: ids[i], queries: p.tableQueries })) }, LABEL) as Promise<TablesResp>;

export const rpStep3 = (o: McpOptions, tables: Table[]): Promise<GroupsResp> =>
  callTool(o, 'ine_select_multiple_table_groups', { requests: tables.map((t) => ({ table_id: String(t.Id) })) }, LABEL) as Promise<GroupsResp>;

export const rpStep4 = (o: McpOptions, requests: Array<Record<string, unknown>>): Promise<ValuesResp> =>
  callTool(o, 'ine_select_multiple_values', { det: 0, requests }, LABEL) as Promise<ValuesResp>;

export const rpStep5 = (o: McpOptions, tables: Table[], choices: RpChoice[]): Promise<{ results: unknown[] }> =>
  callTool(o, 'ine_select_multiple_table_data', { requests: tables.map((t, i) => ({ table_id: String(t.Id), tv: tvOf(choices[i] as RpChoice), nult: (RP_PLANS[i] as RpPlan).nult })) }, LABEL) as Promise<{
    results: unknown[];
  }>;

/** Tabla del plan: la suya por id; si no está, la primera con su nombre (mejor con su periodicidad); si no, la primera. */
export function pickRpTable(tables: Table[], p: RpPlan): Table | undefined {
  const named = tables.filter((t) => p.table.test(t.Nombre));
  return tables.find((t) => String(t.Id) === p.tableId) ?? named.find((t) => t.FK_Periodicidad === p.periodicity) ?? named[0] ?? tables[0];
}

export function pickRpTables(r: TablesResp, ids: string[]): Table[] {
  return RP_PLANS.map((p, i) => notNull(pickRpTable(r.results_by_operation.find((x) => String(x.operation_id) === ids[i])?.tables ?? [], p)));
}

const varsOf = (groups: GroupsResp, tableId: string): Named[] => groups.results_by_table.find((x) => String(x.table_id) === tableId)?.selected_variables ?? [];

/** Petición del paso 4 de un grupo: todos los territorios (sin filtro) o los valores que interesan del resto. */
export function rpGroupRequest(tableId: string, g: Named): Record<string, unknown> {
  const base = { table_id: tableId, group_id: String(g.Id) };
  if (TERRITORIO.test(g.Nombre)) return { ...base, top_n: 300 };
  const queries = RP_GROUPS.find((x) => x.group.test(g.Nombre))?.queries;
  return queries === undefined ? base : { ...base, queries };
}

export function rpValueRequests(tables: Table[], groups: GroupsResp): Array<Record<string, unknown>> {
  return tables.flatMap((t) => varsOf(groups, String(t.Id)).map((g) => rpGroupRequest(String(t.Id), g)));
}

/** Valor que se queda de un grupo que no es de territorios. */
export function pickValue(groupName: string, values: Value[]): Value {
  const pick = RP_GROUPS.find((x) => x.group.test(groupName))?.pick ?? DEFAULT_PICK;
  return notNull(values.find((v) => pick.includes(v.Nombre.toLowerCase())) ?? values[0]);
}

/** Territorios (sin el total nacional) y valores fijos de una tabla, tomados de los objetos del paso 4. */
export function chooseValues(tableId: string, groups: GroupsResp, values: ValuesResp): RpChoice {
  const vars = varsOf(groups, tableId);
  const choice: RpChoice = { territorios: [], fijos: [] };
  for (const r of values.results.filter((x) => String(x.table_id) === tableId)) {
    const name = String(vars.find((v) => String(v.Id) === String(r.group_id))?.Nombre);
    if (TERRITORIO.test(name)) choice.territorios.push(...r.selected_values.filter((v) => v.Nombre.toLowerCase() !== NACIONAL));
    else choice.fijos.push(pickValue(name, r.selected_values));
  }
  if (choice.territorios.length === 0) throw new Error('El INE no devolvió los territorios de la tabla');
  return choice;
}

/** Filtros `FK_Variable:Id` del paso 5: los valores fijos y cada territorio, construidos solo con objetos del paso 4. */
export function tvOf(c: RpChoice): string[] {
  return [...c.fijos, ...c.territorios].map((v) => `${v.FK_Variable}:${v.Id}`);
}

/** Código de un territorio, el mismo que en la tasa de paro: «Castilla - La Mancha» → «castilla-la-mancha». */
export const slug = codigoOf;

const segments = (nombre: unknown): string[] => String(nombre).split('.').map((s) => s.trim());

/** Serie de un territorio: la que lo nombra y, si hay varias, la que nombra también los valores fijos. */
export function serieOf(series: RpSerie[], territorio: Value, fijos: Value[]): RpSerie | undefined {
  const mine = series.filter((s) => segments(s.Nombre).includes(territorio.Nombre));
  return mine.find((s) => fijos.every((f) => segments(s.Nombre).includes(f.Nombre))) ?? mine[0];
}

function checked(o: Obs): { anyo: number; codigo: string; valor: number } {
  if (!Number.isInteger(o.Anyo) || !Number.isFinite(o.Valor)) throw new Error(`Observación con formato distinto (año ${String(o.Anyo)})`);
  return { anyo: o.Anyo as number, codigo: String(o.Periodo?.Codigo), valor: o.Valor as number };
}

/**
 * Valor anual de cada año: el dato si la serie es anual (un dato por año); si es trimestral, la media de los años con
 * sus 4 trimestres, con dos decimales. Un dato sin año o sin valor numérico rechaza la serie.
 */
export function anuales(data: Obs[]): Record<string, number> {
  const years = new Map<number, Map<string, number>>();
  for (const o of data.map(checked)) years.set(o.anyo, (years.get(o.anyo) ?? new Map<string, number>()).set(o.codigo, o.valor));
  const annual = [...years.values()].every((m) => m.size === 1);
  const out: Record<string, number> = {};
  for (const [y, m] of years) {
    const v = [...m.values()];
    if (annual) out[String(y)] = v[0] as number;
    else if (v.length === 4) out[String(y)] = Math.round((v.reduce((a, b) => a + b, 0) / 4) * 100) / 100;
  }
  return out;
}

/** Serie del territorio `i`: la que lo nombra o, si ninguna lo nombra y hay tantas series como territorios, la de su posición. */
export function serieDe(series: RpSerie[], choice: RpChoice, i: number): RpSerie | undefined {
  const t = choice.territorios[i] as Value;
  return serieOf(series, t, choice.fijos) ?? (series.length === choice.territorios.length ? series[i] : undefined);
}

type Bloque = CruceSource['indicadores'][string];

/** Bloque de un indicador con sus territorios, su nombre, su unidad y su fuente (la URL de la tabla). */
function bloqueOf(plan: RpPlan, table: Table, territorios: Bloque['territorios']): Bloque {
  return { nombre: plan.nombre, unidad: plan.unidad, fuente: `${plan.fuente} (https://www.ine.es/jaxiT3/Tabla.htm?t=${String(table.Id)})`, territorios };
}

/**
 * Bloque de un indicador con los 19 territorios; lanza si falta alguno. La serie de cada territorio es la que lo nombra
 * o, si ninguna lo nombra y hay tantas series como territorios, la de su misma posición (el orden de los filtros `tv`).
 */
export function indicadorOf(plan: RpPlan, table: Table, choice: RpChoice, series: RpSerie[]): Bloque {
  if (choice.territorios.length !== TERRITORIOS) throw new Error(`El INE devolvió ${choice.territorios.length} territorios en lugar de ${TERRITORIOS}`);
  const territorios: Bloque['territorios'] = {};
  for (const [i, t] of choice.territorios.entries()) {
    const s = serieDe(series, choice, i);
    if (s === undefined) throw new Error(`Sin datos de ${t.Nombre}`);
    territorios[slug(t.Nombre)] = { nombre: t.Nombre, datos: anuales(s.Data ?? []) };
  }
  return bloqueOf(plan, table, territorios);
}

/** ¿Tiene la observación un año entero y un valor numérico? Las demás no son un dato y no se usan. */
export const esDato = (o: Obs): boolean => Number.isInteger(o.Anyo) && Number.isFinite(o.Valor);

/**
 * Bloque de un indicador con lo que traiga el INE, sin exigir los 19 territorios: cada territorio con al menos un año
 * con dato; los territorios sin serie y las observaciones sin dato (año o valor) se quedan fuera, nunca se inventan.
 */
export function indicadorParcialOf(plan: RpPlan, table: Table, choice: RpChoice, series: RpSerie[]): Bloque {
  const territorios: Bloque['territorios'] = {};
  for (const [i, t] of choice.territorios.entries()) {
    const datos = anuales((serieDe(series, choice, i)?.Data ?? []).filter(esDato));
    if (Object.keys(datos).length > 0) territorios[slug(t.Nombre)] = { nombre: t.Nombre, datos };
  }
  return bloqueOf(plan, table, territorios);
}

/** Cómo se construye el bloque de cada indicador a partir del paso 5. */
export type IndicadorDe = typeof indicadorOf;

/** Series del paso 5 de una tabla (por su id o, si no lo trae, por su posición). */
export function seriesOf(results: unknown[], table: Table, i: number): RpSerie[] {
  const list = results as Array<{ table_id?: unknown; results?: RpSerie[] }>;
  const entry = list.find((r) => String(r.table_id) === String(table.Id)) ?? list[i];
  return notNull(entry?.results);
}

/** Sesión ya abierta: los 5 pasos del MCP para la renta y el paro por comunidad autónoma. */
export async function fetchRentaParo(opts: McpOptions, now: Date = new Date(), indicador: IndicadorDe = indicadorOf): Promise<CruceSource> {
  const ops = await rpStep1(opts);
  const ids = RP_PLANS.map((p) => String(notNull(findOperation(ops.operations, p)).Id));
  const tables = pickRpTables(await rpStep2(opts, ids), ids);
  const groups = await rpStep3(opts, tables);
  const values = await rpStep4(opts, rpValueRequests(tables, groups));
  const choices = tables.map((t) => chooseValues(String(t.Id), groups, values));
  const { results } = await rpStep5(opts, tables, choices);
  const indicadores = Object.fromEntries(RP_PLANS.map((p, i) => [p.key, indicador(p, tables[i] as Table, choices[i] as RpChoice, seriesOf(results, tables[i] as Table, i))]));
  return { fecha_descarga: dayOf(now), indicadores };
}

/** Descarga completa: abre la sesión y devuelve los dos indicadores como datos de «cruce». */
export async function downloadRentaParo(opts: McpOptions, now: Date = new Date()): Promise<CruceSource> {
  return fetchRentaParo(await connect(opts), now);
}

/** Descarga sin exigir los 19 territorios (la de los pares del Explorador): los territorios y años con dato. */
export async function downloadRentaParoParcial(opts: McpOptions, now: Date = new Date()): Promise<CruceSource> {
  return fetchRentaParo(await connect(opts), now, indicadorParcialOf);
}
