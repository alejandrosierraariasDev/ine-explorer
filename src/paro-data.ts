import type { Comparar } from './comparar.js';
import { PARO_ID } from './comparar.js';
import { dayOf, type IpcRecord } from './ipc-data.js';
import { callTool, notNull, type McpOptions } from './mcp.js';
import type { Obs } from './points.js';
import { connect } from './session.js';
import type { GroupsResp, Named, Operation, OperationsResp, Table, TablesResp, ValuesResp } from './steps.js';

/**
 * Tasa de paro (INE, EPA) por comunidad autónoma y trimestre, con los 5 pasos del MCP del INE en una sola sesión. Solo
 * se quedan las 17 comunidades autónomas, Ceuta y Melilla (nunca el total nacional ni provincias).
 */

const LABEL = 'paro-ccaa';
export const EPA_QUERIES = ['EPA', 'encuesta de población activa', 'tasa de paro', 'paro'];
export const TABLE_QUERIES = ['tasas de paro', 'comunidad autónoma', 'sexo', 'edad'];
/** Trimestres pedidos: más de los 12 que se muestran, para que la cuadrícula elija siempre los 12 últimos. */
export const NULT = 16;
export const TERRITORIOS = 19;
export const PARO_INDICADOR = 'Tasa de paro. Ambos sexos. Total edades';
export const PARO_UNIDAD = '%';
export const PARO_FUENTE_NOMBRE = 'INE – Encuesta de Población Activa (EPA)';

export const tableUrl = (id: number | string): string => `https://www.ine.es/jaxiT3/Tabla.htm?t=${String(id)}`;

/** Operación de la EPA: por su código y, si no, por su nombre. */
export function pickOperation(ops: Operation[]): Operation {
  return notNull(ops.find((o) => o.Codigo === 'EPA') ?? ops.find((o) => /Población Activa/i.test(o.Nombre)));
}

/** Tabla de tasas de paro por comunidad autónoma (nunca por provincia), prefiriendo la trimestral. */
export function pickParoTable(tables: Table[]): Table {
  const fit = tables.filter((t) => /tasas? de paro/i.test(t.Nombre) && /comunidad/i.test(t.Nombre) && !/provincia/i.test(t.Nombre));
  return notNull(fit.find((t) => t.FK_Periodicidad === 3) ?? fit[0]);
}

export type Kind = 'ccaa' | 'sexo' | 'edad' | 'otro';

/** Qué es cada variable de la tabla, por su nombre. */
export function kindOf(nombre: string): Kind {
  if (/comunidad|ccaa|territorio/i.test(nombre)) return 'ccaa';
  if (/sexo/i.test(nombre)) return 'sexo';
  return /edad/i.test(nombre) ? 'edad' : 'otro';
}

const REQUEST: Record<Kind, Record<string, unknown>> = {
  ccaa: { top_n: 60 },
  sexo: { queries: ['ambos sexos'] },
  edad: { queries: ['total'] },
  otro: {},
};

const PICK: Record<Exclude<Kind, 'ccaa'>, RegExp> = { sexo: /ambos sexos/i, edad: /^total/i, otro: /total/i };

/** Variables de la tabla devueltas en el paso 3. */
export function variablesOf(tableId: string, groups: GroupsResp): Named[] {
  return groups.results_by_table.find((r) => r.table_id === tableId)?.selected_variables ?? [];
}

/** Paso 4: una petición por variable; todas las comunidades, y el total de sexo y de edad. */
export function paroValueRequests(tableId: string, vars: Named[]): Array<Record<string, unknown>> {
  return vars.map((g) => ({ table_id: tableId, group_id: String(g.Id), ...REQUEST[kindOf(g.Nombre)] }));
}

export interface Filtro {
  tv: string[];
  /** Los valores de comunidad elegidos, en el orden del INE. */
  ccaa: Named[];
}

/** Filtros `FK_Variable:Id` tomados solo de los objetos del paso 4; en las comunidades se descarta el total nacional. */
export function paroTv(tableId: string, vars: Named[], values: ValuesResp): Filtro {
  const tv: string[] = [];
  const ccaa: Named[] = [];
  for (const r of values.results.filter((x) => x.table_id === tableId)) {
    const kind = kindOf(String(vars.find((v) => String(v.Id) === r.group_id)?.Nombre));
    if (kind === 'ccaa') {
      const own = r.selected_values.filter((v) => !/total/i.test(v.Nombre));
      ccaa.push(...own);
      tv.push(...own.map((v) => `${v.FK_Variable}:${v.Id}`));
    } else {
      const v = notNull(r.selected_values.find((s) => PICK[kind].test(s.Nombre)) ?? r.selected_values[0]);
      tv.push(`${v.FK_Variable}:${v.Id}`);
    }
  }
  return { tv, ccaa };
}

const QUARTER_MONTH: Readonly<Record<string, string>> = { '01': '1', '04': '2', '07': '3', '10': '4' };
const QUARTER_CODE: Readonly<Record<string, string>> = { I: '1', II: '2', III: '3', IV: '4' };
const QUARTER = /^T?([1-4])$/i;

/** Trimestre (1–4) de una observación: de su periodo («T3», «III» o «3») y, si no lo dice, del mes de su fecha. */
export function quarterOf(o: Obs): string | undefined {
  const nombre = String(o.Periodo?.Nombre);
  const codigo = String(o.Periodo?.Codigo);
  return QUARTER.exec(nombre)?.[1] ?? QUARTER.exec(codigo)?.[1] ?? QUARTER_CODE[codigo] ?? QUARTER_MONTH[String(o.Fecha).slice(5, 7)];
}

/** Periodo AAAATn de una observación; undefined si no es trimestral. */
export function periodOf(o: Obs): string | undefined {
  const year = typeof o.Anyo === 'number' ? String(o.Anyo) : String(o.Fecha).slice(0, 4);
  const q = quarterOf(o);
  return q !== undefined && /^\d{4}$/.test(year) ? `${year}T${q}` : undefined;
}

export interface Serie {
  Nombre: string;
  Data: Obs[];
}

/** Registros de un territorio: una tasa numérica por trimestre, del más antiguo al más reciente. */
export function territoryRecords(territorio: string, data: Obs[], fuente: string, fecha: string): IpcRecord[] {
  const out = data.flatMap((o) => {
    const periodo = periodOf(o);
    if (periodo === undefined || typeof o.Valor !== 'number' || !Number.isFinite(o.Valor)) return [];
    return [{ indicador: PARO_INDICADOR, territorio, periodo, valor: o.Valor, unidad: PARO_UNIDAD, fuente, fecha_descarga: fecha }];
  });
  return out.sort((a, b) => a.periodo.localeCompare(b.periodo));
}

/** Series del paso 5 → registros, una comunidad por valor elegido; deben salir las 19 con datos. */
export function toParoRecords(series: Serie[], ccaa: Named[], tableId: string, now: Date): IpcRecord[] {
  const fuente = `${PARO_FUENTE_NOMBRE} (${tableUrl(tableId)})`;
  const fecha = dayOf(now);
  const byTerritory = ccaa.map((v) => territoryRecords(v.Nombre, series.find((s) => String(s.Nombre).includes(v.Nombre))?.Data ?? [], fuente, fecha));
  const found = byTerritory.filter((r) => r.length > 0);
  if (found.length !== TERRITORIOS) throw new Error(`El INE devolvió la tasa de paro de ${found.length} territorios, no de ${TERRITORIOS}`);
  return found.flat();
}

const step = (o: McpOptions, tool: string, params: Record<string, unknown>): Promise<unknown> => callTool(o, `ine_select_${tool}`, params, LABEL);

/** Sesión ya abierta: los 5 pasos del MCP para la tasa de paro por comunidad autónoma. */
export async function fetchParoData(opts: McpOptions, now: Date = new Date()): Promise<IpcRecord[]> {
  const op = pickOperation(((await step(opts, 'operation', { queries: EPA_QUERIES })) as OperationsResp).operations);
  const opId = String(op.Id);
  const tables = (await step(opts, 'multiple_tables', { operations: [{ operation_id: opId, queries: TABLE_QUERIES }] })) as TablesResp;
  const table = pickParoTable(tables.results_by_operation.find((r) => r.operation_id === opId)?.tables ?? []);
  const tableId = String(table.Id);
  const vars = variablesOf(tableId, (await step(opts, 'multiple_table_groups', { requests: [{ table_id: tableId }] })) as GroupsResp);
  const values = (await step(opts, 'multiple_values', { det: 0, requests: paroValueRequests(tableId, vars) })) as ValuesResp;
  const { tv, ccaa } = paroTv(tableId, vars, values);
  const data = (await step(opts, 'multiple_table_data', { requests: [{ table_id: tableId, tv, nult: NULT }] })) as { results: Array<{ results?: Serie[] }> };
  return toParoRecords(notNull(data.results[0]).results ?? [], ccaa, tableId, now);
}

/** Descarga completa: abre su propia sesión y devuelve los registros. */
export async function downloadParo(opts: McpOptions, now: Date = new Date()): Promise<IpcRecord[]> {
  return fetchParoData(await connect(opts), now);
}

/** «Madrid, Comunidad de» → «madrid-comunidad-de». */
export function codigoOf(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '')
    .join('-');
}

/** Registros → respuesta de «comparar territorios» de la tasa de paro: los territorios en el orden del INE. */
export function paroCompararOf(records: readonly IpcRecord[]): Comparar {
  const names = [...new Set(records.map((r) => r.territorio))];
  const ref = records[0];
  return {
    indicador: PARO_ID,
    nombre: ref?.indicador ?? PARO_INDICADOR,
    unidad: ref?.unidad ?? PARO_UNIDAD,
    fuente: ref?.fuente ?? '',
    fecha_descarga: ref?.fecha_descarga ?? '',
    total_territorios: names.length,
    territorios: names.map((nombre) => ({
      codigo: codigoOf(nombre),
      nombre,
      datos: records.filter((r) => r.territorio === nombre).map((r) => ({ periodo: r.periodo, valor: r.valor })),
    })),
  };
}
