import { callTool, notNull, type McpOptions } from './mcp.js';
import { connect } from './session.js';
import { dayOf } from './ipc-data.js';
import type { GroupsResp, Named, OperationsResp, Operation, Table, TablesResp, Value, ValuesResp } from './steps.js';
import { tableUrl } from './ocupados.js';
import { edadDe, piramideOf, type Piramide, type Serie } from './piramide.js';
import { GRUPO_CCAA } from './ocupados-data.js';
import { sinTildes } from './ocupados.js';

const LABEL = 'poblacion';

/** Operación de población: la Estadística Continua de Población (o cifras de población / padrón). */
export function pickOperation(ops: Operation[]): Operation | undefined {
  return ops.find((o) => /continua de población|cifras de población/i.test(o.Nombre)) ?? ops.find((o) => /población|padrón/i.test(o.Nombre));
}

/** Tabla del paso 2 con los campos que usa la pirámide: su código (ámbito) y el primer año que publica. */
export type TablaPoblacion = Table & { Codigo?: string; Anyo_Periodo_ini?: string };

const OTRAS_DIMENSIONES = /comunidad|provincia|municipio|nacionalidad|país|extranjer|autónom|islas|viviendas|generación/i;

/** ¿Es de ámbito nacional? Su código empieza por NAC o su nombre lo dice («… Total nacional»). */
export const esNacional = (t: TablaPoblacion): boolean => /^NAC/i.test(String(t.Codigo)) || /\bnacional\b/i.test(t.Nombre);

/** ¿Es una tabla nacional solo por sexo y edad (simple o por grupos)? */
export function esNacionalSexoEdad(t: TablaPoblacion): boolean {
  return /sexo y (grupo (quinquenal )?de )?edad/i.test(t.Nombre) && !OTRAS_DIMENSIONES.test(t.Nombre) && esNacional(t);
}

/** ¿Publica el INE en ella los grupos quinquenales de edad tal cual? */
export const esQuinquenal = (t: TablaPoblacion): boolean => /quinquenal/i.test(t.Nombre);

/**
 * Tabla nacional de población por sexo y edad: la que publica los grupos quinquenales si la hay (sus grupos son los del
 * INE) y, entre las del mismo tipo, la de la serie más larga (el primer año más antiguo).
 */
export function pickTable(tables: TablaPoblacion[]): TablaPoblacion | undefined {
  const inicio = (t: TablaPoblacion): number => Number(t.Anyo_Periodo_ini ?? Infinity);
  const orden = (t: TablaPoblacion): number => (esQuinquenal(t) ? 0 : 1);
  return tables.filter(esNacionalSexoEdad).sort((a, b) => orden(a) - orden(b) || inicio(a) - inicio(b))[0];
}

/** Valores que se quedan de cada grupo (variable) de la tabla: hombres y mujeres, los grupos quinquenales y un total en el resto. */
export function choose(group: string, values: Value[]): Value[] {
  if (/sexo/i.test(group)) return values.filter((v) => /^(hombres|mujeres)$/i.test(v.Nombre.trim()));
  if (/edad/i.test(group)) return values.filter((v) => edadDe(v.Nombre) !== undefined);
  const total = values.find((v) => /^(total|nacional|españa)/i.test(v.Nombre.trim())) ?? values.find((v) => !/porcentaje|variaci/i.test(v.Nombre));
  return total === undefined ? [] : [total];
}

/** `FK_Variable:Id` de los valores elegidos, tomados de los mismos objetos del paso 4; lanza si falta un sexo o los grupos de edad. */
export function tvOf(groups: GroupsResp, values: ValuesResp, tableId: string, pick: (group: string, values: Value[]) => Value[] = choose): string[] {
  const vars: Named[] = groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? [];
  const picked = values.results.filter((r) => r.table_id === tableId).flatMap((r) => pick(String(vars.find((v) => String(v.Id) === r.group_id)?.Nombre), r.selected_values));
  if (!picked.some((v) => /^hombres$/i.test(v.Nombre.trim())) || !picked.some((v) => /^mujeres$/i.test(v.Nombre.trim())) || !picked.some((v) => edadDe(v.Nombre) !== undefined)) throw new Error('La tabla de población no trae sexo y grupos de edad');
  return picked.map((v) => `${v.FK_Variable}:${v.Id}`);
}

export interface DataResp {
  results: Array<{ table_id?: string; source?: { table?: { url?: string } }; results: Serie[] }>;
}

/** Todos los valores de cada grupo (hasta 300): las edades simples son más de 100. */
export const extra = (): Record<string, unknown> => ({ top_n: 300 });

type Entrada = DataResp['results'][number];

/** ¿Es de comunidades autónomas, por sexo y edad (simple o por grupos)? */
export function esCcaaSexoEdad(t: TablaPoblacion): boolean {
  return /sexo y (grupo (quinquenal )?de )?edad/i.test(t.Nombre) && /comunidad|autónom/i.test(t.Nombre) && !/provincia|municipio|nacionalidad|país|extranjer|islas|viviendas|generación/i.test(t.Nombre);
}

/** Tabla de comunidades autónomas por sexo y edad: la de grupos quinquenales si la hay y, si no, la de serie más larga. */
export function pickTableCcaa(tables: TablaPoblacion[]): TablaPoblacion | undefined {
  const inicio = (t: TablaPoblacion): number => Number(t.Anyo_Periodo_ini ?? Infinity);
  const orden = (t: TablaPoblacion): number => (esQuinquenal(t) ? 0 : 1);
  return tables.filter(esCcaaSexoEdad).sort((a, b) => orden(a) - orden(b) || inicio(a) - inicio(b))[0];
}

/** Como `choose`, pero en el grupo de las comunidades solo la pedida (`ine`, sobre el nombre sin tildes); si no está, lanza. */
export function chooseCcaa(ine: RegExp): (group: string, values: Value[]) => Value[] {
  return (group, values) => {
    if (!GRUPO_CCAA.test(group)) return choose(group, values);
    const found = values.find((v) => ine.test(sinTildes(v.Nombre)));
    if (found === undefined) throw new Error('La tabla de población no trae la comunidad pedida');
    return [found];
  };
}

/** Qué se descarga: España (por defecto) o una comunidad, y los dos años (por defecto, el primero y el último). */
export interface Consulta {
  comunidad?: { nombre: string; ine: RegExp };
  anios?: [number, number];
}

/** Paso 2: la tabla de población de la operación elegida; lanza si no hay ninguna. */
async function tablaDe(opts: McpOptions, id: string, pick: (t: TablaPoblacion[]) => TablaPoblacion | undefined = pickTable): Promise<TablaPoblacion> {
  const tablesResp = (await callTool(opts, 'ine_select_multiple_tables', { operations: [{ operation_id: id, queries: ['sexo y edad', 'grupo quinquenal de edad', 'sexo', 'edad'] }], top_n: 500 }, LABEL)) as TablesResp;
  return notNull(pick(tablesResp.results_by_operation.find((x) => x.operation_id === id)?.tables ?? []));
}

/**
 * Peticiones del paso 5: el último periodo publicado (nult=1) y la serie entera (desde 1900, sin fin). No se fía del
 * primer año de los metadatos de la tabla (Anyo_Periodo_ini): los dos años de la pirámide los decide `extremos` con los
 * datos que de verdad llegan, el primero y el último.
 */
export function peticionesDatos(table: TablaPoblacion, tv: string[]): Array<Record<string, unknown>> {
  const table_id = String(table.Id);
  return [{ table_id, tv, nult: 1 }, { table_id, tv, date: '19000101:' }];
}

/** Peticiones del paso 4: todos los grupos (variables) de la tabla, con todos sus valores. */
export function peticionesDe(groups: GroupsResp, tableId: string): Array<Record<string, unknown>> {
  const vars = groups.results_by_table.find((x) => x.table_id === tableId)?.selected_variables ?? [];
  return vars.map((g) => ({ table_id: tableId, group_id: String(g.Id), ...extra() }));
}

/** Resultados del paso 5 de la tabla pedida (uno por petición); lanza si no hay ninguno. */
export function entradasDe(data: DataResp, tableId: string): [Entrada, ...Entrada[]] {
  const [primera, ...resto] = data.results.filter((r) => r.table_id === tableId);
  return [notNull(primera), ...resto];
}

/** Fuente: el nombre de la tabla y su URL oficial del INE (la de la respuesta solo si es del INE). */
export function fuenteDe(table: Table, entry: Entrada): { nombre: string; url: string } {
  const url = entry.source?.table?.url;
  const oficial = typeof url === 'string' && url.startsWith('https://www.ine.es/');
  return { nombre: `INE – ${table.Nombre}`, url: oficial ? url : tableUrl(String(table.Id)) };
}

/** Sesión ya abierta: los 5 pasos del MCP, en orden y en la misma sesión, para la población por sexo y grupo de edad. */
export async function fetchPiramide(opts: McpOptions, now: Date = new Date(), consulta: Consulta = {}): Promise<Piramide> {
  const ops = (await callTool(opts, 'ine_select_operation', { queries: ['población', 'estadística continua de población', 'cifras de población', 'padrón'] }, LABEL)) as OperationsResp;
  const table = await tablaDe(opts, String(notNull(pickOperation(ops.operations)).Id), consulta.comunidad === undefined ? pickTable : pickTableCcaa);
  const tableId = String(table.Id);
  const groups = (await callTool(opts, 'ine_select_multiple_table_groups', { requests: [{ table_id: tableId }] }, LABEL)) as GroupsResp;
  const values = (await callTool(opts, 'ine_select_multiple_values', { det: 0, requests: peticionesDe(groups, tableId) }, LABEL)) as ValuesResp;
  const tv = tvOf(groups, values, tableId, consulta.comunidad === undefined ? choose : chooseCcaa(consulta.comunidad.ine));
  const data = (await callTool(opts, 'ine_select_multiple_table_data', { requests: peticionesDatos(table, tv) }, LABEL)) as DataResp;
  const entries = entradasDe(data, tableId);
  return piramideOf(entries.flatMap((e) => e.results), fuenteDe(table, entries[0]), dayOf(now), { territorio: consulta.comunidad?.nombre, anios: consulta.anios });
}

/** Descarga completa: abre la sesión y devuelve la pirámide de España. */
export async function downloadPiramide(opts: McpOptions, now: Date = new Date(), consulta: Consulta = {}): Promise<Piramide> {
  return fetchPiramide(await connect(opts), now, consulta);
}
