import type { Obs } from './points.js';

/** Los 4 sectores de la EPA, en el orden en que se apilan (de abajo arriba) y se listan en la leyenda. */
export const SECTORES = [
  { id: 'agricultura', nombre: 'Agricultura', texto: /agricultura/i },
  { id: 'industria', nombre: 'Industria', texto: /industria/i },
  { id: 'construccion', nombre: 'Construcción', texto: /construcci/i },
  { id: 'servicios', nombre: 'Servicios', texto: /servicios/i },
] as const;

export type SectorId = (typeof SECTORES)[number]['id'];

/** Ocupados (miles de personas) de cada sector en un trimestre (AAAA-Tn). */
export type OcupadosDato = { periodo: string } & Record<SectorId, number>;

/** Respuesta de la consulta «ocupados-sector» (España o una comunidad, miles de personas), del trimestre más antiguo al más reciente. */
export interface Ocupados {
  indicador: string;
  territorio: string;
  unidad: string;
  fuente: string;
  fuente_url: string;
  fecha_descarga: string;
  desde: string;
  hasta: string;
  datos: OcupadosDato[];
}

/** España y las 17 comunidades autónomas del selector de territorio, con el trozo de ruta de su consulta. */
export const TERRITORIOS: ReadonlyArray<{ nombre: string; slug: string }> = [
  ['España', 'espana'],
  ['Andalucía', 'andalucia'],
  ['Aragón', 'aragon'],
  ['Asturias', 'asturias'],
  ['Baleares', 'baleares'],
  ['Canarias', 'canarias'],
  ['Cantabria', 'cantabria'],
  ['Castilla y León', 'castilla-y-leon'],
  ['Castilla-La Mancha', 'castilla-la-mancha'],
  ['Cataluña', 'cataluna'],
  ['Comunidad Valenciana', 'comunidad-valenciana'],
  ['Extremadura', 'extremadura'],
  ['Galicia', 'galicia'],
  ['Madrid', 'madrid'],
  ['Murcia', 'murcia'],
  ['Navarra', 'navarra'],
  ['País Vasco', 'pais-vasco'],
  ['La Rioja', 'la-rioja'],
].map(([nombre, slug]) => ({ nombre: nombre as string, slug: slug as string }));

/**
 * Cómo llama el INE a cada comunidad autónoma (por su trozo de ruta), comparando sin tildes ni mayúsculas: acepta los
 * nombres oficiales («Balears, Illes», «Rioja, La», «Castilla - La Mancha»…) y los usuales.
 */
export const TERRITORIO_INE: Readonly<Record<string, RegExp>> = {
  andalucia: /^andalucia$/,
  aragon: /^aragon$/,
  asturias: /^(asturias(, principado de)?|principado de asturias)$/,
  baleares: /^(balears, illes|illes balears|islas baleares|baleares)$/,
  canarias: /^canarias$/,
  cantabria: /^cantabria$/,
  'castilla-y-leon': /^castilla y leon$/,
  'castilla-la-mancha': /^castilla[ -]*la mancha$/,
  cataluna: /^(cataluna|catalunya)$/,
  'comunidad-valenciana': /^(comunitat valenciana|comunidad valenciana)$/,
  extremadura: /^extremadura$/,
  galicia: /^galicia$/,
  madrid: /^(madrid(, comunidad de)?|comunidad de madrid)$/,
  murcia: /^(murcia(, region de)?|region de murcia)$/,
  navarra: /^(navarra(, comunidad foral de)?|comunidad foral de navarra)$/,
  'pais-vasco': /^(pais vasco|euskadi)$/,
  'la-rioja': /^(rioja, la|la rioja)$/,
};

/** Texto sin tildes, en minúsculas, sin espacios de sobra y sin el código delante («01 Andalucía»), para comparar nombres de territorios. */
export function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/^\d+ /, '');
}

/** Comunidad autónoma de un trozo de ruta (nunca España); undefined si no es ninguna. */
export function comunidadDe(slug: string): { nombre: string; slug: string; ine: RegExp } | undefined {
  const t = TERRITORIOS.find((x) => x.slug === slug && TERRITORIO_INE[slug] !== undefined);
  return t === undefined ? undefined : { ...t, ine: TERRITORIO_INE[slug] as RegExp };
}

/** Ruta de la consulta «ocupados-sector» de un territorio. */
export const rutaOcupados = (slug: string): string => `/data/ocupados-sector/${slug}.json`;

export const OCUPADOS_PATH = '/data/ocupados-sector/espana.json';
export const INDICADOR = 'Ocupados por sector económico. Valores absolutos';
export const TERRITORIO = 'España';
export const UNIDAD = 'miles de personas';
export const FUENTE_NOMBRE = 'INE – Encuesta de Población Activa (EPA)';
/** Trimestres que se piden al MCP (10 años). */
export const TRIMESTRES = 40;

const ROMANOS: Record<string, number | undefined> = { I: 1, II: 2, III: 3, IV: 4 };

/** Trimestre (1–4) de una observación: por su nombre «T1»…«T4» o, si no, por su código «I»…«IV». */
export function quarterOf(o: Obs): number | undefined {
  const m = /^T([1-4])$/.exec(String(o.Periodo?.Nombre));
  return m === null ? ROMANOS[String(o.Periodo?.Codigo)] : Number(m[1]);
}

/** Series de la respuesta de datos del MCP → observaciones de cada sector, por el nombre de la serie. */
export function porSector(series: ReadonlyArray<{ Nombre?: string; Data?: Obs[] }>): Map<SectorId, Obs[]> {
  const out = new Map<SectorId, Obs[]>();
  for (const s of series) {
    const sector = SECTORES.find((x) => x.texto.test(String(s.Nombre)));
    if (sector !== undefined && !out.has(sector.id)) out.set(sector.id, s.Data ?? []);
  }
  return out;
}

/** Periodo (AAAA-Tn) → valor de las observaciones válidas de una serie. */
function valores(data: Obs[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const o of data) {
    const q = quarterOf(o);
    if (q !== undefined && typeof o.Anyo === 'number' && Number.isFinite(o.Valor)) out.set(`${o.Anyo}-T${q}`, o.Valor as number);
  }
  return out;
}

/** Trimestres en los que están los 4 sectores, del más antiguo al más reciente; lanza si falta un sector o no hay ninguno. */
export function datosOf(series: Map<SectorId, Obs[]>): OcupadosDato[] {
  const maps = SECTORES.map((s) => [s.id, valores(series.get(s.id) ?? [])] as const);
  const periodos = [...valores(series.get(SECTORES[0].id) ?? []).keys()].filter((p) => maps.every(([, m]) => m.has(p)));
  if (periodos.length === 0) throw new Error('El INE no devolvió ocupados de los 4 sectores en los mismos trimestres');
  const rows = periodos.map((periodo) => Object.fromEntries([['periodo', periodo], ...maps.map(([id, m]) => [id, m.get(periodo)])]) as OcupadosDato);
  return rows.sort((a, b) => a.periodo.localeCompare(b.periodo));
}

/** Los datos con sus metadatos (fuente, día de descarga y primer y último trimestre). */
export function ocupadosOf(datos: OcupadosDato[], fuenteUrl: string, fecha: string, territorio: string = TERRITORIO): Ocupados {
  return {
    indicador: INDICADOR,
    territorio,
    unidad: UNIDAD,
    fuente: `${FUENTE_NOMBRE} (${fuenteUrl})`,
    fuente_url: fuenteUrl,
    fecha_descarga: fecha,
    desde: datos[0]?.periodo ?? '',
    hasta: datos.at(-1)?.periodo ?? '',
    datos,
  };
}

/** Dirección de una tabla del INE. */
export const tableUrl = (id: string | number): string => `https://www.ine.es/jaxiT3/Tabla.htm?t=${String(id)}`;
