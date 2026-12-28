import type { Campo } from './serie.js';

/** Los campos documentados de la respuesta de «cruce» (documento y pruebas de contrato). Todos obligatorios. */
export const CRUCE_FIELDS: readonly Campo[] = [
  { nombre: 'periodo', tipo: 'string', descripcion: 'Periodo (AAAA) al que se refieren los valores de ambos indicadores: el recibido como parámetro.' },
  { nombre: 'indicador_a', tipo: 'object', descripcion: 'El primer indicador cruzado.' },
  { nombre: 'indicador_a.id', tipo: 'string', descripcion: 'Identificador del indicador A, p. ej. «ipc-indice».' },
  { nombre: 'indicador_a.nombre', tipo: 'string', descripcion: 'Nombre del indicador A.' },
  { nombre: 'indicador_a.unidad', tipo: 'string', descripcion: 'Unidad de los valores del indicador A.' },
  { nombre: 'indicador_b', tipo: 'object', descripcion: 'El segundo indicador cruzado.' },
  { nombre: 'indicador_b.id', tipo: 'string', descripcion: 'Identificador del indicador B, p. ej. «coste-salarial».' },
  { nombre: 'indicador_b.nombre', tipo: 'string', descripcion: 'Nombre del indicador B.' },
  { nombre: 'indicador_b.unidad', tipo: 'string', descripcion: 'Unidad de los valores del indicador B.' },
  { nombre: 'fuente', tipo: 'string', descripcion: 'Origen de los datos (INE) y dirección de sus tablas.' },
  { nombre: 'fecha_descarga', tipo: 'string', descripcion: 'Día (AAAA-MM-DD, UTC) en que se descargaron los datos del INE.' },
  { nombre: 'total_territorios', tipo: 'number', descripcion: 'Número de territorios de la respuesta, entero.' },
  { nombre: 'territorios', tipo: 'array', descripcion: 'Un elemento por territorio con dato de ambos indicadores.' },
  { nombre: 'territorios[].codigo', tipo: 'string', descripcion: 'Identificador del territorio, p. ej. «espana».' },
  { nombre: 'territorios[].nombre', tipo: 'string', descripcion: 'Nombre del territorio, p. ej. «España».' },
  { nombre: 'territorios[].valor_a', tipo: 'number', descripcion: 'Valor del indicador A en ese territorio, en el periodo pedido, con punto decimal.' },
  { nombre: 'territorios[].valor_b', tipo: 'number', descripcion: 'Valor del indicador B en ese territorio, en el periodo pedido, con punto decimal.' },
];

export interface CruceIndicador {
  id: string;
  nombre: string;
  unidad: string;
}

export interface CruceTerritorio {
  codigo: string;
  nombre: string;
  valor_a: number;
  valor_b: number;
}

export interface Cruce {
  periodo: string;
  indicador_a: CruceIndicador;
  indicador_b: CruceIndicador;
  fuente: string;
  fecha_descarga: string;
  total_territorios: number;
  territorios: CruceTerritorio[];
}

/** Datos publicados (public/data/cruce/indicadores.json): por indicador, territorio y periodo. */
export interface CruceSource {
  fecha_descarga: string;
  indicadores: Record<string, { nombre: string; unidad: string; fuente: string; territorios: Record<string, { nombre: string; datos: Record<string, number> }> }>;
}

export const CRUCE_PATH = '/cruce';
export const CRUCE_EXAMPLE = { indicador_a: 'ipc-indice', indicador_b: 'coste-salarial', periodo: '2025' } as const;
/** Petición del ejemplo real de la documentación. */
export const CRUCE_EXAMPLE_URL = `${CRUCE_PATH}?indicador_a=${CRUCE_EXAMPLE.indicador_a}&indicador_b=${CRUCE_EXAMPLE.indicador_b}&periodo=${CRUCE_EXAMPLE.periodo}`;

export type CruceResult = { ok: true; value: Cruce } | { ok: false; status: 400 | 404; error: string };

/** Valor propio de `key` (nunca heredado del prototipo). */
const own = <T>(obj: Record<string, T>, key: string): T | undefined => (Object.hasOwn(obj, key) ? obj[key] : undefined);

const bad = (error: string): CruceResult => ({ ok: false, status: 400, error });

/** Respuesta de «cruce» para dos indicadores y un periodo; error 400 si falta un parámetro o el indicador no existe, 404 si no hay datos de ese periodo. */
export function cruceOf(source: CruceSource, query: string | undefined): CruceResult {
  const params = new URLSearchParams(query);
  const a = params.get('indicador_a');
  const b = params.get('indicador_b');
  const periodo = params.get('periodo');
  if (a === null || b === null || periodo === null) return bad('Faltan parámetros: indicador_a, indicador_b y periodo');
  const ia = own(source.indicadores, a);
  const ib = own(source.indicadores, b);
  if (ia === undefined || ib === undefined) return bad('Indicador desconocido');
  const territorios = Object.entries(ia.territorios).flatMap(([codigo, t]) => {
    const valor_a = own(t.datos, periodo);
    const other = own(ib.territorios, codigo);
    const valor_b = other === undefined ? undefined : own(other.datos, periodo);
    return valor_a === undefined || valor_b === undefined ? [] : [{ codigo, nombre: t.nombre, valor_a, valor_b }];
  });
  if (territorios.length === 0) return { ok: false, status: 404, error: 'Sin datos de ese periodo' };
  const meta = (id: string, i: { nombre: string; unidad: string }): CruceIndicador => ({ id, nombre: i.nombre, unidad: i.unidad });
  const fuente = ia.fuente === ib.fuente ? ia.fuente : `${ia.fuente}; ${ib.fuente}`;
  return { ok: true, value: { periodo, indicador_a: meta(a, ia), indicador_b: meta(b, ib), fuente, fecha_descarga: source.fecha_descarga, total_territorios: territorios.length, territorios } };
}

/** Indicadores del gráfico de dispersión de «Relaciones»: los descarga del INE la capa de datos (src/renta-paro-data.ts). */
export const RENTA = 'renta-neta-media-persona';
export const PARO = 'tasa-paro';
/** Fichero propio con la respuesta de «cruce» de renta y paro del último año común (lo sirve la app y lo escribe el build). */
export const CRUCE_RENTA_PARO_PATH = `/data/cruce/${RENTA}/${PARO}.json`;

/** Ruta del fichero propio con los años que tienen las dos series completas (el selector de año de la dispersión). */
export const CRUCE_PERIODOS_PATH = `/data/cruce/${RENTA}/${PARO}/periodos.json`;

/** Fichero propio con la respuesta de «cruce» de renta y paro de un año (el selector de año de la dispersión). */
export function cruceAnioPath(periodo: string): string {
  return `/data/cruce/${RENTA}/${PARO}/${periodo}.json`;
}

/** Año del fichero de «cruce» de renta y paro de `path` (`cruceAnioPath`); undefined si `path` no es uno de ellos. */
export function anioDePath(path: string): string | undefined {
  return new RegExp(`^/data/cruce/${RENTA}/${PARO}/(\\d{4})\\.json$`).exec(path)?.[1];
}

/**
 * Periodos en los que los dos indicadores tienen valor a la vez en el mayor número de territorios, de menor a mayor.
 * Vacío si un indicador no existe o no comparten ningún periodo.
 */
export function periodosComunes(source: CruceSource, a: string, b: string): string[] {
  const ia = own(source.indicadores, a);
  const ib = own(source.indicadores, b);
  if (ia === undefined || ib === undefined) return [];
  const counts = new Map<string, number>();
  for (const [codigo, t] of Object.entries(ia.territorios)) {
    const other = own(ib.territorios, codigo)?.datos ?? {};
    for (const p of Object.keys(t.datos).filter((k) => Object.hasOwn(other, k))) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  const max = Math.max(...counts.values());
  return [...counts].filter(([, n]) => n === max).map(([p]) => p).sort((x, y) => x.localeCompare(y));
}

/** Último periodo en el que los dos indicadores tienen valor a la vez (el mayor de `periodosComunes`). */
export function ultimoPeriodoComun(source: CruceSource, a: string, b: string): string | undefined {
  return periodosComunes(source, a, b).pop();
}

/** Años del selector de la dispersión: `{ periodos }`; 404 si renta y paro no comparten ninguno. */
export function periodosRentaParo(source: CruceSource): PeriodosResult {
  return periodosPar(source, RENTA, PARO);
}

/**
 * Lista de periodos en común de un par con la respuesta de «cruce» de cada uno (`cruces`, por periodo): el Explorador
 * decide entre aviso y gráfico con esta única respuesta, sin pedir después cada periodo.
 */
export interface PeriodosPar {
  periodos: string[];
  cruces: Record<string, Cruce>;
}

export type PeriodosResult = { ok: true; value: PeriodosPar } | { ok: false; status: 404; error: string };

/** Periodos en común de `a` y `b` con la respuesta de «cruce» de cada uno; 404 si no comparten ninguno. */
export function periodosPar(source: CruceSource, a: string, b: string): PeriodosResult {
  const periodos = periodosComunes(source, a, b);
  if (periodos.length === 0) return { ok: false, status: 404, error: 'Sin datos de ese periodo' };
  // Cada periodo común tiene dato de los dos en algún territorio: su «cruce» siempre sale bien.
  const cruce = (periodo: string): Cruce => (cruceOf(source, new URLSearchParams({ indicador_a: a, indicador_b: b, periodo }).toString()) as { ok: true; value: Cruce }).value;
  return { ok: true, value: { periodos, cruces: Object.fromEntries(periodos.map((p) => [p, cruce(p)])) } };
}

/** Respuesta de «cruce» de renta y paro de `periodo` (la misma que la consulta con ese periodo). */
export function cruceRentaParoAnio(source: CruceSource, periodo: string): CruceResult {
  return cruceOf(source, new URLSearchParams({ indicador_a: RENTA, indicador_b: PARO, periodo }).toString());
}

/** Respuesta de «cruce» de renta y paro en su último periodo común; 404 si no comparten ninguno. */
export function cruceRentaParo(source: CruceSource): CruceResult {
  const periodo = ultimoPeriodoComun(source, RENTA, PARO);
  if (periodo === undefined) return { ok: false, status: 404, error: 'Sin datos de ese periodo' };
  return cruceRentaParoAnio(source, periodo);
}

/** Cuerpo JSON de una respuesta de «cruce» (el mismo en la consulta y en el fichero propio). */
export function cruceBody(c: Cruce): string {
  return JSON.stringify(c, null, 2);
}

/** Respuesta del ejemplo real de la documentación; lanza si los datos no la contienen. */
export function cruceExampleOf(source: CruceSource): Cruce {
  const r = cruceOf(source, CRUCE_EXAMPLE_URL.split('?')[1]);
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

/** JSON Schema (todos los campos documentados, obligatorios y con tipo) de la respuesta de «cruce». */
export function cruceSchema(fields: readonly Campo[] = CRUCE_FIELDS): Record<string, unknown> {
  return objectSchema(fields, '');
}

function objectSchema(fields: readonly Campo[], prefix: string): Record<string, unknown> {
  const own = fields.filter((f) => f.nombre.startsWith(prefix) && !/[.[]/.test(f.nombre.slice(prefix.length)));
  const properties: Record<string, unknown> = {};
  for (const f of own) {
    const name = f.nombre.slice(prefix.length);
    properties[name] = propertySchema(fields, f);
  }
  return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
}

function propertySchema(fields: readonly Campo[], f: Campo): Record<string, unknown> {
  if (f.tipo === 'object') return objectSchema(fields, `${f.nombre}.`);
  if (f.tipo === 'array') return { type: 'array', items: objectSchema(fields, `${f.nombre}[].`) };
  return { type: f.tipo };
}

/** Fichero propio de un par de indicadores con datos publicados: sus periodos en común o la respuesta de «cruce» de un año. */
export interface ParPath {
  a: string;
  b: string;
  fichero: string;
}

/** Par y fichero de una ruta `/data/cruce/{a}/{b}/{periodos|AAAA}.json`; undefined si no es de ese tipo. */
export function parDePath(path: string): ParPath | undefined {
  const m = /^\/data\/cruce\/([a-z0-9-]+)\/([a-z0-9-]+)\/(periodos|\d{4})\.json$/.exec(path);
  return m === null ? undefined : { a: m[1] as string, b: m[2] as string, fichero: m[3] as string };
}

/** Ruta del fichero propio de un par (`fichero` es «periodos» o el año). */
export function parPath(a: string, b: string, fichero: string): string {
  return `/data/cruce/${a}/${b}/${fichero}.json`;
}

/** Contenido del fichero propio de un par a partir de los datos publicados: sus periodos en común o la respuesta de «cruce» de un año. */
export function parRespuesta(source: CruceSource, p: ParPath): CruceResult | PeriodosResult {
  if (p.fichero !== 'periodos') return cruceOf(source, new URLSearchParams({ indicador_a: p.a, indicador_b: p.b, periodo: p.fichero }).toString());
  return periodosPar(source, p.a, p.b);
}

/** Ficheros propios de un par (ruta y contenido): sus periodos en común y la respuesta de «cruce» de cada uno; ninguno si no comparten periodos. */
export function ficherosPar(source: CruceSource, a: string, b: string): Array<readonly [string, unknown]> {
  const r = periodosPar(source, a, b);
  if (!r.ok) return [];
  const anios = Object.entries(r.value.cruces).map(([p, c]) => [parPath(a, b, p), c] as const);
  return [[parPath(a, b, 'periodos'), r.value], ...anios];
}

/** Ficheros propios de todos los pares de `ids` (en los dos órdenes) con periodos en común: los que lee el Explorador publicado. */
export function ficherosPares(source: CruceSource, ids: readonly string[]): Array<readonly [string, unknown]> {
  return ids.flatMap((a) => ids.filter((b) => b !== a).flatMap((b) => ficherosPar(source, a, b)));
}
