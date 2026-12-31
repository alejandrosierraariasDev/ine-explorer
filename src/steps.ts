import { callTool, notNull, type McpOptions } from './mcp.js';

export interface Named {
  Id: number;
  Nombre: string;
}
export interface Operation extends Named {
  Codigo?: string;
}
export interface Table extends Named {
  FK_Periodicidad: number;
  Ultima_Modificacion?: string;
}
export interface Value extends Named {
  FK_Variable: number;
}
export interface OperationsResp {
  operations: Operation[];
}
export interface TablesResp {
  results_by_operation: Array<{ operation_id: string; tables: Table[] }>;
}
export interface GroupsResp {
  results_by_table: Array<{ table_id: string; selected_variables: Named[] }>;
}
export interface ValuesResp {
  results: Array<{ table_id: string; group_id: string; selected_values: Value[] }>;
}

const LABEL = 'ipc+salarios';
export const QUERIES = ['IPC', 'índice de precios de consumo', 'coste laboral', 'encuesta trimestral de coste laboral'];

export interface SeriesPlan {
  key: 'ipc' | 'salarios';
  operationId: string;
  code: string;
  operation: RegExp;
  tableQueries: string[];
  periodicity: number;
  nult: number;
}

/** Valores a pedir por grupo (según su nombre) y cuál se queda. */
const GROUPS: Array<{ group: RegExp; queries?: string[]; pick?: RegExp }> = [
  { group: /ECOICOP/i, queries: ['general'] },
  { group: /Tipo de dato/i, pick: /^Índice$/ },
  { group: /Sectores/i, queries: ['industria construcción servicios'] },
  { group: /Componentes/i, queries: ['coste salarial total'] },
];

export const PLANS: SeriesPlan[] = [
  {
    key: 'ipc',
    operationId: '25',
    code: 'IPC',
    operation: /\(IPC\)/,
    tableQueries: ['general', 'nacional', 'grupos ECOICOP'],
    periodicity: 1,
    nult: 100,
  },
  {
    key: 'salarios',
    operationId: '303',
    code: 'ETCL',
    operation: /Trimestral de Coste Laboral|\(ETCL\)/,
    tableQueries: ['coste salarial', 'coste laboral por trabajador', 'nacional'],
    periodicity: 3,
    nult: 100,
  },
];

export interface Chosen {
  plan: SeriesPlan;
  table: Table;
  tv: string[];
}

export const step1 = (o: McpOptions): Promise<OperationsResp> =>
  callTool(o, 'ine_select_operation', { queries: QUERIES }, LABEL) as Promise<OperationsResp>;

/** Operación del plan: por id, si no por código y, en último caso, por nombre. Lo mostrado sale del paso 5. */
export function findOperation(ops: Operation[], p: Pick<SeriesPlan, 'operationId' | 'code' | 'operation'>): Operation | undefined {
  return (
    ops.find((o) => String(o.Id) === p.operationId) ??
    ops.find((o) => o.Codigo === p.code) ??
    ops.find((o) => p.operation.test(o.Nombre))
  );
}

export function operationIds(r: OperationsResp): string[] {
  return PLANS.map((p) => String(notNull(findOperation(r.operations, p)).Id));
}

export const step2 = (o: McpOptions, ids: string[]): Promise<TablesResp> =>
  callTool(
    o,
    'ine_select_multiple_tables',
    { operations: PLANS.map((p, i) => ({ operation_id: ids[i], queries: p.tableQueries })) },
    LABEL,
  ) as Promise<TablesResp>;

/** Primera tabla devuelta para la operación, prefiriendo la de la periodicidad del plan; nunca por nombre. */
export function pickTable(tables: Table[], p: SeriesPlan): Table | undefined {
  return tables.find((t) => t.FK_Periodicidad === p.periodicity) ?? tables[0];
}

export function pickTables(r: TablesResp, ids: string[]): Table[] {
  return PLANS.map((p, i) => notNull(pickTable(r.results_by_operation.find((x) => x.operation_id === ids[i])?.tables ?? [], p)));
}

export const step3 = (o: McpOptions, tables: Table[]): Promise<GroupsResp> =>
  callTool(o, 'ine_select_multiple_table_groups', { requests: tables.map((t) => ({ table_id: String(t.Id) })) }, LABEL) as Promise<GroupsResp>;

function groupRequest(tableId: string, g: Named): Record<string, unknown> {
  const queries = GROUPS.find((x) => x.group.test(g.Nombre))?.queries;
  return { table_id: tableId, group_id: String(g.Id), ...(queries ? { queries } : {}) };
}

export function valueRequests(tables: Table[], groups: GroupsResp): Array<Record<string, unknown>> {
  return tables.flatMap((t) => {
    const vars = groups.results_by_table.find((x) => x.table_id === String(t.Id))?.selected_variables ?? [];
    return vars.map((g) => groupRequest(String(t.Id), g));
  });
}

export const step4 = (o: McpOptions, requests: Array<Record<string, unknown>>): Promise<ValuesResp> =>
  callTool(o, 'ine_select_multiple_values', { det: 0, requests }, LABEL) as Promise<ValuesResp>;

/** `FK_Variable:Id` del valor elegido de cada grupo, tomado del mismo objeto devuelto en el paso 4. */
export function tvFor(tableId: string, groups: GroupsResp, values: ValuesResp, typePick?: RegExp): string[] {
  const vars = groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? [];
  return values.results
    .filter((r) => r.table_id === tableId)
    .map((r) => {
      const name = String(vars.find((v) => String(v.Id) === r.group_id)?.Nombre);
      const group = GROUPS.find((g) => g.group.test(name));
      const pick = typePick !== undefined && /Tipo de dato/i.test(name) ? typePick : group?.pick;
      const v = notNull(pick ? r.selected_values.find((s) => pick.test(s.Nombre)) : r.selected_values[0]);
      return `${v.FK_Variable}:${v.Id}`;
    });
}

export const step5 = (o: McpOptions, tables: Table[], tvs: string[][]): Promise<{ results: unknown[] }> =>
  callTool(
    o,
    'ine_select_multiple_table_data',
    { requests: tables.map((t, i) => ({ table_id: String(t.Id), tv: tvs[i], nult: PLANS[i]?.nult })) },
    LABEL,
  ) as Promise<{ results: unknown[] }>;
