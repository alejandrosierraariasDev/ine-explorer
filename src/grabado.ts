/**
 * Respuestas grabadas del MCP real del INE (las cinco del flujo, con la serie larga del 18-12-2026 en el paso 5) y un
 * MCP en proceso que las devuelve. Con ellas la construcción publica la portada y la consulta «serie» aunque no tenga
 * INE_MCP_URL: datos del INE tal como los dio, nunca cifras escritas a mano.
 */
import { readFileSync } from 'node:fs';
import { dayOf, toRecords, type IpcRecord } from './ipc-data.js';
import { succeed, type IpcState } from './ipc-state.js';
import type { Fetcher } from './mcp.js';
import type { Obs } from './points.js';
import type { Comparar } from './comparar.js';
import { downloadParo, paroCompararOf } from './paro-data.js';
import { serieOf, type Serie } from './serie.js';
import { downloadPiramide } from './piramide-data.js';
import type { Piramide } from './piramide.js';
import type { CruceSource } from './cruce.js';
import { downloadRentaParo } from './renta-paro-data.js';

/** Día en que se grabaron las respuestas (fecha de descarga de lo que se publica con ellas). */
export const FECHA_GRABACION = new Date('2026-12-18T00:00:00Z');

/** Ficheros de las respuestas grabadas, en el orden de los pasos (relativos a tests/fixtures). */
export const FICHEROS = ['step1.json', 'step2.json', 'step3.json', 'step4.json', 'serie-larga/step5.json'] as const;

/**
 * Respuestas grabadas del MCP real del INE (servidor oficial, commit 36cba9cd) para la tasa de paro por comunidad
 * autónoma (EPA, tabla 14506, 16 trimestres), en el orden de los pasos: con ellas se publica «comparar territorios».
 */
export const FICHEROS_EPA = ['epa-grabada/step1.json', 'epa-grabada/step2.json', 'epa-grabada/step3.json', 'epa-grabada/step4.json', 'epa-grabada/step5.json'] as const;

/** Día en que se grabaron las respuestas de la tasa de paro. */
export const FECHA_GRABACION_EPA = new Date('2026-12-23T00:00:00Z');

/**
 * Respuestas grabadas del MCP real del INE (servidor oficial, commit 36cba9cd) para la población residente por sexo y
 * edad simple (Estadística Continua de Población, tabla 56934): el último periodo (1-1-2026) y el primer año (1971).
 */
export const FICHEROS_POB = ['pob-grabada/step1.json', 'pob-grabada/step2.json', 'pob-grabada/step3.json', 'pob-grabada/step4.json', 'pob-grabada/step5.json'] as const;

/** Día en que se grabaron las respuestas de la población. */
export const FECHA_GRABACION_POB = new Date('2026-12-25T00:00:00Z');

/**
 * Respuestas grabadas del MCP real del INE (servidor oficial, commit 36cba9cd) para la renta neta media por persona (ECV,
 * tabla 9947) y la tasa de paro (EPA, tabla 65334) de las 17 comunidades autónomas, Ceuta y Melilla.
 */
export const FICHEROS_RP = ['rp-grabada/step1.json', 'rp-grabada/step2.json', 'rp-grabada/step3.json', 'rp-grabada/step4.json', 'rp-grabada/step5.json'] as const;

/** Día en que se grabaron las respuestas de la renta y el paro. */
export const FECHA_GRABACION_RP = new Date('2026-12-28T00:00:00Z');

/** Herramientas del MCP del INE, en el orden en que se llaman. */
export const HERRAMIENTAS = ['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data'] as const;

const leer = (fichero: string): unknown => JSON.parse(readFileSync(new URL(`../tests/fixtures/${fichero}`, import.meta.url), 'utf8'));

/** Las cinco respuestas grabadas (el JSON que devuelve cada herramienta), en el orden de los pasos. */
export const grabadas = (): unknown[] => FICHEROS.map(leer);

/** Las cinco respuestas grabadas de la tasa de paro por comunidad autónoma (EPA), en el orden de los pasos. */
export const grabadasEpa = (): unknown[] => FICHEROS_EPA.map(leer);

/** Las cinco respuestas grabadas de la población por sexo y edad, en el orden de los pasos. */
export const grabadasPob = (): unknown[] => FICHEROS_POB.map(leer);

/** Las cinco respuestas grabadas de la renta y el paro por comunidad autónoma, en el orden de los pasos. */
export const grabadasRp = (): unknown[] => FICHEROS_RP.map(leer);

/** Sesión del MCP grabado. */
export const SESION = 'grabado';
/** Dirección con la que se llama al MCP grabado (no es una URL de red: el doble no la usa). */
export const URL_GRABADO = 'grabado:';

interface Peticion {
  id?: number;
  method: string;
  params?: { name?: string };
}

const respuesta = (cuerpo: unknown, cabeceras: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(cuerpo), { headers: { 'content-type': 'application/json', ...cabeceras } });

/** Envoltorio JSON-RPC de una herramienta, como lo devuelve el MCP real (texto JSON en content y structuredContent). */
function resultado(id: number | undefined, cuerpo: unknown): unknown {
  const text = JSON.stringify(cuerpo);
  return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }], isError: false, structuredContent: { result: text } } };
}

/** MCP en proceso: abre sesión y responde a cada herramienta con su respuesta grabada; lo demás es un error 400. */
export function mcpGrabado(respuestas: readonly unknown[] = grabadas()): Fetcher {
  return (_url, init) => {
    const peticion = JSON.parse(init?.body as string) as Peticion;
    if (peticion.method === 'initialize') return Promise.resolve(respuesta({ jsonrpc: '2.0', id: peticion.id, result: {} }, { 'mcp-session-id': SESION }));
    if (peticion.method === 'notifications/initialized') return Promise.resolve(new Response(null, { status: 202 }));
    const paso = HERRAMIENTAS.indexOf(String(peticion.params?.name) as (typeof HERRAMIENTAS)[number]);
    if (peticion.method !== 'tools/call' || paso < 0) return Promise.resolve(new Response('petición no grabada', { status: 400 }));
    return Promise.resolve(respuesta(resultado(peticion.id, respuestas[paso])));
  };
}

/** Clave AAAA-MM de una observación mensual. */
const mesDe = (o: Obs): string => `${String(o.Anyo)}-${String(o.Periodo?.Codigo)}`;

/** El mismo mes del año anterior (AAAA-MM). */
const haceUnAno = (mes: string): string => `${String(Number(mes.slice(0, 4)) - 1)}-${mes.slice(5)}`;

/**
 * Índices mensuales del IPC (el INE los da del más reciente al más antiguo) → variación anual en %, con un decimal,
 * como la publica el INE: (índice del mes / índice del mismo mes del año anterior − 1) × 100. Los meses sin el del
 * año anterior no tienen variación y no salen. Devuelve observaciones con la forma de las del INE.
 */
export function variacionAnual(indices: readonly Obs[]): Obs[] {
  const porMes = new Map(indices.map((o) => [mesDe(o), Number(o.Valor)]));
  return indices.flatMap((o) => {
    const antes = porMes.get(haceUnAno(mesDe(o)));
    if (antes === undefined) return [];
    return [{ Anyo: o.Anyo, Periodo: o.Periodo, Valor: Number(((Number(o.Valor) / antes - 1) * 100).toFixed(1)) }];
  });
}

/** Observaciones del IPC (primera tabla) en la respuesta grabada del paso 5. */
function indicesGrabados(paso5: unknown): Obs[] {
  const entrada = (paso5 as { results: Array<{ results: Array<{ Data: Obs[] }> }> }).results[0];
  return entrada?.results[0]?.Data ?? [];
}

/** Fichero propio del IPC (variación anual) calculado con el índice general grabado. */
export function registrosGrabados(respuestas: readonly unknown[] = grabadas()): IpcRecord[] {
  return toRecords(variacionAnual(indicesGrabados(respuestas[4])), FECHA_GRABACION);
}

/** Respuesta de «serie» que se publica con la web (public/data/serie/ipc-general/espana.json). */
export function serieGrabada(respuestas: readonly unknown[] = grabadas()): Serie {
  return serieOf(registrosGrabados(respuestas));
}

/** Respuesta de «comparar territorios» de la tasa de paro que se publica con la web (comparar/paro-ccaa.json). */
export async function paroGrabado(respuestas: readonly unknown[] = grabadasEpa()): Promise<Comparar> {
  return paroCompararOf(await paroRegistrosGrabados(respuestas));
}

/** Registros de la tasa de paro de las respuestas grabadas: la misma descarga de la app, contra el MCP grabado. */
function paroRegistrosGrabados(respuestas: readonly unknown[]): Promise<IpcRecord[]> {
  return downloadParo({ url: URL_GRABADO, fetcher: mcpGrabado(respuestas) }, FECHA_GRABACION_EPA);
}

let estadoEpa: Promise<IpcState> | undefined;

/**
 * Último dato bueno de partida de la tasa de paro en la app: el que publica la web (las respuestas grabadas del MCP real,
 * con su día de grabación). Se calcula una vez; si el INE no da la EPA y la app no tiene otro, se sirve este con su aviso.
 */
export function paroGrabadoEstado(): Promise<IpcState> {
  estadoEpa ??= (async () => succeed(undefined, await paroRegistrosGrabados(grabadasEpa()), dayOf(FECHA_GRABACION_EPA)))();
  return estadoEpa;
}

/**
 * Respuesta de «piramide» de las respuestas grabadas: la misma descarga de la app, contra el MCP grabado. La publica la
 * web sin INE_MCP_URL y es el dato de partida de la app si el INE no da la población.
 */
export function piramideGrabada(respuestas: readonly unknown[] = grabadasPob()): Promise<Piramide> {
  return downloadPiramide({ url: URL_GRABADO, fetcher: mcpGrabado(respuestas) }, FECHA_GRABACION_POB);
}

let fuenteRp: Promise<CruceSource> | undefined;

/**
 * Renta y paro de partida de «cruce» en la app: la descarga completa de siempre contra las respuestas grabadas del MCP
 * real, con su día de grabación. Se calcula una vez; si el INE no da la renta y el paro y la app no tiene otros, se
 * sirven estos marcados como fallo de actualización.
 */
export function rentaParoGrabada(): Promise<CruceSource> {
  fuenteRp ??= downloadRentaParo({ url: URL_GRABADO, fetcher: mcpGrabado(grabadasRp()) }, FECHA_GRABACION_RP);
  return fuenteRp;
}
