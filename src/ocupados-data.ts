import { callTool, notNull, type McpOptions } from './mcp.js';
import { connect } from './session.js';
import { dayOf } from './ipc-data.js';
import type { Obs } from './points.js';
import type { GroupsResp, Named, OperationsResp, Operation, Table, TablesResp, Value, ValuesResp } from './steps.js';
import { datosOf, ocupadosOf, porSector, SECTORES, sinTildes, tableUrl, TRIMESTRES, type Ocupados } from './ocupados.js';

const LABEL = 'epa';
const OPERATION_ID = '30';

/** Operación de la EPA: por id, si no por código y, en último caso, por nombre. */
export function pickOperation(ops: Operation[]): Operation | undefined {
  return ops.find((o) => String(o.Id) === OPERATION_ID) ?? ops.find((o) => o.Codigo === 'EPA') ?? ops.find((o) => /Población Activa|\(EPA\)/i.test(o.Nombre));
}

/** Tabla de ocupados por sector: nacional, trimestral y en valores absolutos si hay varias. */
export function pickTable(tables: Table[]): Table | undefined {
  const bySector = tables.filter((t) => /ocupados/i.test(t.Nombre) && /sector/i.test(t.Nombre));
  const national = bySector.filter((t) => !/comunidad|provincia|autónom/i.test(t.Nombre));
  return national.find((t) => t.FK_Periodicidad === 3) ?? national[0] ?? bySector[0];
}

/** Valor que se queda de cada grupo de la tabla, según el nombre del grupo (varios valores solo en el de sectores). */
export function choose(group: string, values: Value[]): Value[] {
  if (/sector/i.test(group)) return SECTORES.flatMap((s) => values.find((v) => s.texto.test(v.Nombre)) ?? []);
  const rules: Array<[RegExp, RegExp]> = [
    [/sexo/i, /ambos|total/i],
    [/tipo de dato/i, /dato base|absolut/i],
  ];
  const rule = rules.find(([g]) => g.test(group))?.[1] ?? /^total/i;
  const found = values.find((v) => rule.test(v.Nombre)) ?? values.find((v) => !/porcentaje|variaci/i.test(v.Nombre));
  return found === undefined ? [] : [found];
}

/** Peso de una tabla candidata (menos es mejor): en porcentajes, no trimestral o ya cerrada (con fecha de fin). */
export function pesoTabla(t: Table & { FechaRef_fin?: unknown }): number {
  const cerrada = t.FechaRef_fin !== undefined && t.FechaRef_fin !== null && t.FechaRef_fin !== 'null';
  return (/porcentaje/i.test(t.Nombre) ? 4 : 0) + (t.FK_Periodicidad === 3 ? 0 : 2) + (cerrada ? 1 : 0);
}

/** Tabla de ocupados por sector y comunidad autónoma: en valores absolutos, trimestral y vigente si hay varias. */
export function pickTableCcaa(tables: Array<Table & { FechaRef_fin?: unknown }>): Table | undefined {
  const porCcaa = tables.filter((t) => /ocupados/i.test(t.Nombre) && /sector/i.test(t.Nombre) && /comunidad|autónom/i.test(t.Nombre));
  return porCcaa.reduce<Table | undefined>((best, t) => (best === undefined || pesoTabla(t) < pesoTabla(best) ? t : best), undefined);
}

/** Términos del paso 2 por comunidades: cada uno exige todas sus palabras, para que la lista de la EPA no se recorte. */
export const QUERIES_CCAA = ['ocupados sector comunidad autónoma', 'ocupados sector económico comunidad', 'ocupados sector comunidades'];

/** Grupo de las comunidades autónomas de una tabla, por su nombre. */
export const GRUPO_CCAA = /comunidad|autónom|ccaa/i;

/**
 * Como `choose`, pero en el grupo de las comunidades se queda solo con la comunidad pedida (`ine`, sobre el nombre sin
 * tildes); si no está, lanza: nunca se cae al total nacional.
 */
export function chooseCcaa(ine: RegExp): (group: string, values: Value[]) => Value[] {
  return (group, values) => {
    if (!GRUPO_CCAA.test(group)) return choose(group, values);
    const found = values.find((v) => ine.test(sinTildes(v.Nombre)));
    if (found === undefined) throw new Error('La tabla de la EPA no trae la comunidad pedida');
    return [found];
  };
}

/** `FK_Variable:Id` de los valores elegidos, tomados de los mismos objetos devueltos en el paso 4; lanza si falta algún sector. */
export function tvOf(groups: GroupsResp, values: ValuesResp, tableId: string, pick: (group: string, values: Value[]) => Value[] = choose): string[] {
  const vars: Named[] = groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? [];
  const picked = values.results
    .filter((r) => r.table_id === tableId)
    .flatMap((r) => pick(String(vars.find((v) => String(v.Id) === r.group_id)?.Nombre), r.selected_values));
  if (SECTORES.some((s) => !picked.some((v) => s.texto.test(v.Nombre)))) throw new Error('La tabla de la EPA no trae los 4 sectores');
  return picked.map((v) => `${v.FK_Variable}:${v.Id}`);
}

interface DataResp {
  results: Array<{ table_id?: string; source?: { table?: { url?: string } }; results: Array<{ Nombre?: string; Data?: Obs[] }> }>;
}

/** Dirección de la tabla que da el MCP en su fuente, solo si es del INE; si no, la construida con el id de la tabla. */
export function urlOf(url: unknown, tableId: string): string {
  return typeof url === 'string' && url.startsWith('https://www.ine.es/') ? url : tableUrl(tableId);
}

/** Lo que cambia entre la descarga de España y la de una comunidad: tabla, valores y nombre del territorio. */
interface Plan {
  tableQueries: string[];
  topN?: number;
  pickTable: (tables: Table[]) => Table | undefined;
  extra: (group: Named) => Record<string, unknown>;
  pick: (group: string, values: Value[]) => Value[];
  territorio?: string;
}

/** Sesión ya abierta: los 5 pasos del MCP, en orden y en la misma sesión, para los ocupados por sector de la EPA. */
async function cincoPasos(opts: McpOptions, plan: Plan, now: Date): Promise<Ocupados> {
  const ops = (await callTool(opts, 'ine_select_operation', { queries: ['EPA', 'encuesta de población activa', 'ocupados'] }, LABEL)) as OperationsResp;
  const id = String(notNull(pickOperation(ops.operations)).Id);
  const tablesResp = (await callTool(opts, 'ine_select_multiple_tables', { operations: [{ operation_id: id, queries: plan.tableQueries }], ...(plan.topN === undefined ? {} : { top_n: plan.topN }) }, LABEL)) as TablesResp;
  const table = notNull(plan.pickTable(tablesResp.results_by_operation.find((x) => x.operation_id === id)?.tables ?? []));
  const tableId = String(table.Id);
  const groups = (await callTool(opts, 'ine_select_multiple_table_groups', { requests: [{ table_id: tableId }] }, LABEL)) as GroupsResp;
  const requests = (groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? []).map((g) => ({ table_id: tableId, group_id: String(g.Id), ...plan.extra(g) }));
  const values = (await callTool(opts, 'ine_select_multiple_values', { det: 0, requests }, LABEL)) as ValuesResp;
  const tv = tvOf(groups, values, tableId, plan.pick);
  const data = (await callTool(opts, 'ine_select_multiple_table_data', { requests: [{ table_id: tableId, tv, nult: TRIMESTRES }] }, LABEL)) as DataResp;
  const entry = notNull(data.results.find((r) => r.table_id === tableId) ?? data.results[0]);
  return ocupadosOf(datosOf(porSector(entry.results)), urlOf(entry.source?.table?.url, tableId), dayOf(now), plan.territorio);
}

/** Sesión ya abierta: los 5 pasos del MCP para los ocupados por sector (EPA, España). */
export async function fetchOcupados(opts: McpOptions, now: Date = new Date()): Promise<Ocupados> {
  return cincoPasos(opts, { tableQueries: ['ocupados', 'sector', 'nacional'], pickTable, extra: () => ({}), pick: choose }, now);
}

/** Comunidad autónoma de una descarga: su nombre (el del selector) y cómo la llama el INE. */
export interface Comunidad {
  nombre: string;
  ine: RegExp;
}

/** Valores que se piden de más en el grupo de las comunidades: todas (hay 20 con el total y las ciudades autónomas). */
export function extraCcaa(group: Named): Record<string, unknown> {
  return GRUPO_CCAA.test(group.Nombre) ? { top_n: 300 } : {};
}

/** Sesión ya abierta: los 5 pasos del MCP para los ocupados por sector de una comunidad autónoma (EPA). */
export async function fetchOcupadosTerritorio(opts: McpOptions, territorio: Comunidad, now: Date = new Date()): Promise<Ocupados> {
  const plan: Plan = { tableQueries: QUERIES_CCAA, topN: 500, pickTable: pickTableCcaa, extra: extraCcaa, pick: chooseCcaa(territorio.ine), territorio: territorio.nombre };
  return cincoPasos(opts, plan, now);
}

/** Descarga completa de una comunidad: abre la sesión y devuelve sus ocupados por sector. */
export async function downloadOcupadosTerritorio(opts: McpOptions, territorio: Comunidad, now: Date = new Date()): Promise<Ocupados> {
  return fetchOcupadosTerritorio(await connect(opts), territorio, now);
}

/** Descarga completa: abre la sesión y devuelve los ocupados por sector. */
export async function downloadOcupados(opts: McpOptions, now: Date = new Date()): Promise<Ocupados> {
  return fetchOcupados(await connect(opts), now);
}
