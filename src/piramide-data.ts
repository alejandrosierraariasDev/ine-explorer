import { callTool, notNull, type McpOptions } from './mcp.js';
import { connect } from './session.js';
import { dayOf } from './ipc-data.js';
import type { GroupsResp, Named, OperationsResp, Operation, Table, TablesResp, Value, ValuesResp } from './steps.js';
import { tableUrl } from './ocupados.js';
import { grupoDe, piramideOf, type Piramide, type Serie } from './piramide.js';

const LABEL = 'poblacion';

/** Operación de población: la Estadística Continua de Población (o cifras de población / padrón). */
export function pickOperation(ops: Operation[]): Operation | undefined {
  return ops.find((o) => /continua de población|cifras de población/i.test(o.Nombre)) ?? ops.find((o) => /población|padrón/i.test(o.Nombre));
}

/** Tabla nacional de población por sexo y grupos quinquenales de edad. */
export function pickTable(tables: Table[]): Table | undefined {
  const quinquenal = tables.filter((t) => /quinquenal/i.test(t.Nombre) && /sexo/i.test(t.Nombre));
  const nacional = quinquenal.filter((t) => !/comunidad|provincia|municipio|nacionalidad|país|extranjer|autónom/i.test(t.Nombre));
  return nacional[0] ?? quinquenal[0];
}

/** Valores que se quedan de cada grupo (variable) de la tabla: hombres y mujeres, los grupos quinquenales y un total en el resto. */
export function choose(group: string, values: Value[]): Value[] {
  if (/sexo/i.test(group)) return values.filter((v) => /^(hombres|mujeres)$/i.test(v.Nombre.trim()));
  if (/edad/i.test(group)) return values.filter((v) => grupoDe(v.Nombre) !== undefined);
  const total = values.find((v) => /^(total|nacional|españa)/i.test(v.Nombre.trim())) ?? values.find((v) => !/porcentaje|variaci/i.test(v.Nombre));
  return total === undefined ? [] : [total];
}

/** `FK_Variable:Id` de los valores elegidos, tomados de los mismos objetos del paso 4; lanza si falta un sexo o los grupos de edad. */
export function tvOf(groups: GroupsResp, values: ValuesResp, tableId: string): string[] {
  const vars: Named[] = groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? [];
  const picked = values.results.filter((r) => r.table_id === tableId).flatMap((r) => choose(String(vars.find((v) => String(v.Id) === r.group_id)?.Nombre), r.selected_values));
  if (!picked.some((v) => /^hombres$/i.test(v.Nombre.trim())) || !picked.some((v) => /^mujeres$/i.test(v.Nombre.trim())) || !picked.some((v) => grupoDe(v.Nombre) !== undefined)) throw new Error('La tabla de población no trae sexo y grupos de edad');
  return picked.map((v) => `${v.FK_Variable}:${v.Id}`);
}

interface DataResp {
  results: Array<{ table_id?: string; source?: { table?: { url?: string } }; results: Serie[] }>;
}

/** Todos los valores de cada grupo (hasta 300): los grupos de edad son más de 20. */
export const extra = (): Record<string, unknown> => ({ top_n: 300 });

/** Sesión ya abierta: los 5 pasos del MCP, en orden y en la misma sesión, para la población por sexo y grupo de edad. */
export async function fetchPiramide(opts: McpOptions, now: Date = new Date()): Promise<Piramide> {
  const ops = (await callTool(opts, 'ine_select_operation', { queries: ['población', 'estadística continua de población', 'cifras de población', 'padrón'] }, LABEL)) as OperationsResp;
  const id = String(notNull(pickOperation(ops.operations)).Id);
  const tablesResp = (await callTool(opts, 'ine_select_multiple_tables', { operations: [{ operation_id: id, queries: ['quinquenal', 'sexo', 'edad'] }], top_n: 500 }, LABEL)) as TablesResp;
  const table = notNull(pickTable(tablesResp.results_by_operation.find((x) => x.operation_id === id)?.tables ?? []));
  const tableId = String(table.Id);
  const groups = (await callTool(opts, 'ine_select_multiple_table_groups', { requests: [{ table_id: tableId }] }, LABEL)) as GroupsResp;
  const requests = (groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? []).map((g) => ({ table_id: tableId, group_id: String(g.Id), ...extra() }));
  const values = (await callTool(opts, 'ine_select_multiple_values', { det: 0, requests }, LABEL)) as ValuesResp;
  const tv = tvOf(groups, values, tableId);
  const data = (await callTool(opts, 'ine_select_multiple_table_data', { requests: [{ table_id: tableId, tv, nult: 100 }] }, LABEL)) as DataResp;
  const entry = notNull(data.results.find((r) => r.table_id === tableId) ?? data.results[0]);
  const url = entry.source?.table?.url;
  const fuente = { nombre: `INE – ${table.Nombre}`, url: typeof url === 'string' && url.startsWith('https://www.ine.es/') ? url : tableUrl(tableId) };
  return piramideOf(entry.results, fuente, dayOf(now));
}

/** Descarga completa: abre la sesión y devuelve la pirámide de España. */
export async function downloadPiramide(opts: McpOptions, now: Date = new Date()): Promise<Piramide> {
  return fetchPiramide(await connect(opts), now);
}
