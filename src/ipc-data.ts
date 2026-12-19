import { notNull, type McpOptions } from './mcp.js';
import type { Obs } from './points.js';
import { connect } from './session.js';
import { operationIds, pickTables, step1, step2, step3, step4, step5, tvFor, valueRequests } from './steps.js';

/** Un registro del fichero propio de datos del IPC (ver public/data/README.md). */
export interface IpcRecord {
  indicador: string;
  territorio: string;
  periodo: string;
  valor: number;
  unidad: string;
  fuente: string;
  fecha_descarga: string;
}

export const INDICADOR = 'IPC general. Variación anual';
export const TERRITORIO = 'España';
export const UNIDAD = '%';
export const FUENTE_NOMBRE = 'INE – Índice de Precios de Consumo';
export const TABLE_URL = 'https://www.ine.es/jaxiT3/Tabla.htm?t=76125';
export const FUENTE = `${FUENTE_NOMBRE} (${TABLE_URL})`;
/** Máximo de periodos que admite el MCP en una petición. */
export const MONTHS = 100;

const ANNUAL = /^Variación anual$/;
const MONTH = /^(0[1-9]|1[0-2])$/;

/** Fecha (AAAA-MM-DD, UTC) de la descarga. */
export const dayOf = (now: Date): string => now.toISOString().slice(0, 10);

function recordOf(o: Obs, fecha: string): IpcRecord | undefined {
  const code = String(o.Periodo?.Codigo);
  if (!MONTH.test(code)) return undefined;
  if (typeof o.Anyo !== 'number' || typeof o.Valor !== 'number' || !Number.isFinite(o.Valor)) throw new Error(`Observación mensual con formato distinto (periodo ${String(o.Anyo)}-${code})`);
  const periodo = `${String(o.Anyo).padStart(4, '0')}-${code}`;
  return { indicador: INDICADOR, territorio: TERRITORIO, periodo, valor: o.Valor, unidad: UNIDAD, fuente: FUENTE, fecha_descarga: fecha };
}

/**
 * Observaciones mensuales del INE (las más recientes primero) → registros propios, del más antiguo al más reciente.
 * Las que no son mensuales se ignoran; si una mensual no trae año o valor numérico, se rechaza toda la respuesta.
 */
export function toRecords(data: Obs[], now: Date): IpcRecord[] {
  const fecha = dayOf(now);
  const records = data.flatMap((o) => recordOf(o, fecha) ?? []);
  if (records.length === 0) throw new Error('El INE no devolvió datos mensuales del IPC');
  return records.sort((a, b) => a.periodo.localeCompare(b.periodo));
}

/** Sesión ya abierta: los 5 pasos del MCP para la variación anual del IPC general nacional. */
export async function fetchIpcData(opts: McpOptions, now: Date = new Date()): Promise<IpcRecord[]> {
  const ids = operationIds(await step1(opts));
  const table = notNull(pickTables(await step2(opts, ids), ids)[0]);
  const groups = await step3(opts, [table]);
  const values = await step4(opts, valueRequests([table], groups));
  const tv = tvFor(String(table.Id), groups, values, ANNUAL);
  const { results } = await step5(opts, [table], [tv]);
  const entry = notNull(results[0]) as { results: Array<{ Data: Obs[] }> };
  return toRecords(entry.results[0]?.Data ?? [], now);
}

/** Descarga completa: abre la sesión y devuelve el fichero propio. */
export async function downloadIpc(opts: McpOptions, now: Date = new Date()): Promise<IpcRecord[]> {
  return fetchIpcData(await connect(opts), now);
}
