import { callTool, notNull, type McpOptions } from './mcp.js';
import { connect } from './session.js';
import { dayOf } from './ipc-data.js';
import type { Obs } from './points.js';
import type { GroupsResp, Named, OperationsResp, Operation, Table, TablesResp, Value, ValuesResp } from './steps.js';
import { datosOf, ocupadosOf, porSector, SECTORES, tableUrl, TRIMESTRES, type Ocupados } from './ocupados.js';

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

/** `FK_Variable:Id` de los valores elegidos, tomados de los mismos objetos devueltos en el paso 4; lanza si falta algún sector. */
export function tvOf(groups: GroupsResp, values: ValuesResp, tableId: string): string[] {
  const vars: Named[] = groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? [];
  const picked = values.results
    .filter((r) => r.table_id === tableId)
    .flatMap((r) => choose(String(vars.find((v) => String(v.Id) === r.group_id)?.Nombre), r.selected_values));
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

/** Sesión ya abierta: los 5 pasos del MCP para los ocupados por sector (EPA, España). */
export async function fetchOcupados(opts: McpOptions, now: Date = new Date()): Promise<Ocupados> {
  const ops = (await callTool(opts, 'ine_select_operation', { queries: ['EPA', 'encuesta de población activa', 'ocupados'] }, LABEL)) as OperationsResp;
  const id = String(notNull(pickOperation(ops.operations)).Id);
  const tablesResp = (await callTool(opts, 'ine_select_multiple_tables', { operations: [{ operation_id: id, queries: ['ocupados', 'sector', 'nacional'] }] }, LABEL)) as TablesResp;
  const table = notNull(pickTable(tablesResp.results_by_operation.find((x) => x.operation_id === id)?.tables ?? []));
  const tableId = String(table.Id);
  const groups = (await callTool(opts, 'ine_select_multiple_table_groups', { requests: [{ table_id: tableId }] }, LABEL)) as GroupsResp;
  const requests = (groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? []).map((g) => ({ table_id: tableId, group_id: String(g.Id) }));
  const values = (await callTool(opts, 'ine_select_multiple_values', { det: 0, requests }, LABEL)) as ValuesResp;
  const tv = tvOf(groups, values, tableId);
  const data = (await callTool(opts, 'ine_select_multiple_table_data', { requests: [{ table_id: tableId, tv, nult: TRIMESTRES }] }, LABEL)) as DataResp;
  const entry = notNull(data.results.find((r) => r.table_id === tableId) ?? data.results[0]);
  return ocupadosOf(datosOf(porSector(entry.results)), urlOf(entry.source?.table?.url, tableId), dayOf(now));
}

/** Descarga completa: abre la sesión y devuelve los ocupados por sector. */
export async function downloadOcupados(opts: McpOptions, now: Date = new Date()): Promise<Ocupados> {
  return fetchOcupados(await connect(opts), now);
}
