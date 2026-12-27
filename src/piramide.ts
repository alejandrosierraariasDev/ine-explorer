import type { Obs } from './points.js';

/** Ruta de la consulta «piramide» de España: población residente por sexo y grupo quinquenal de edad. */
export const PIRAMIDE_PATH = '/data/piramide/espana.json';

/** Un grupo de edad de 5 años: sus hombres y mujeres en el primer y en el último año (en ese orden). */
export interface GrupoEdad {
  grupo: string;
  hombres: [number, number];
  mujeres: [number, number];
}

/** Respuesta de la consulta «piramide»: dos años (el primero y el último disponibles) y un grupo por fila. */
export interface Piramide {
  territorio: string;
  unidad: string;
  fuente: string;
  fuente_url: string;
  fecha_descarga: string;
  anios: [number, number];
  /** Todos los años con datos de este territorio: los que ofrecen los selectores de año. */
  anios_disponibles?: number[];
  grupos: GrupoEdad[];
}

/** Una serie de la tabla: su nombre («Total Nacional. 0 años. Hombres. Población. Número.») y sus observaciones. */
export interface Serie {
  Nombre?: string;
  Data?: Obs[];
}

/** Edad que nombra una serie: una edad simple (inicio = fin), un rango (De 0 a 4 años) o un grupo abierto (fin undefined). */
export interface Edad {
  inicio: number;
  fin: number | undefined;
}

type Sexo = 'hombres' | 'mujeres';

/** Número entero de una palabra («85»); undefined si no lo es. */
const numero = (palabra: string | undefined): number | undefined => (/^\d+$/.test(String(palabra)) ? Number(palabra) : undefined);

/** ¿Nombran las palabras tras la edad un grupo abierto («y más años» o «años y más»)? */
const esAbierto = (resto: string[]): boolean => /^(años? )?y m[aá]s( |$)/.test(resto.join(' '));

/** Edad de un trozo del nombre ya en palabras: «0 años», «1 año», «0 a 4 años», «85 y más años» o «100 años y más». */
function edadDePalabras(palabras: string[]): Edad | undefined {
  const [primera, segunda, tercera] = palabras;
  const inicio = numero(primera);
  if (inicio === undefined) return undefined;
  if (esAbierto(palabras.slice(1))) return { inicio, fin: undefined };
  const fin = segunda === 'a' ? numero(tercera) : undefined;
  if (fin !== undefined) return { inicio, fin };
  return segunda === 'año' || segunda === 'años' ? { inicio, fin: inicio } : undefined;
}

/** Palabras de un trozo del nombre, en minúsculas, con «-» como «a» y sin el «de» inicial («De 0 a 4» → 0 a 4). */
function palabrasDe(trozo: string): string[] {
  const palabras = trozo.toLowerCase().split('-').join(' a ').split(' ').filter((p) => p !== '');
  return palabras[0] === 'de' ? palabras.slice(1) : palabras;
}

/** Edad de la serie por su nombre («0 años», «1 año», «De 0 a 4 años», «85 y más años»); undefined si no nombra una edad. */
export function edadDe(nombre: string): Edad | undefined {
  for (const trozo of nombre.split('.')) {
    const edad = edadDePalabras(palabrasDe(trozo));
    if (edad !== undefined) return edad;
  }
  return undefined;
}

/** Sexo de la serie por su nombre. */
export function sexoDe(nombre: string): Sexo | undefined {
  if (/hombres/i.test(nombre)) return 'hombres';
  return /mujeres/i.test(nombre) ? 'mujeres' : undefined;
}

/** Valor de cada año: el de la observación más reciente de ese año. */
export function porAnio(data: Obs[]): Map<number, number> {
  const best = new Map<number, { fecha: string; valor: number }>();
  for (const o of data) {
    if (typeof o.Anyo !== 'number' || typeof o.Valor !== 'number') continue;
    const fecha = String(o.Fecha ?? '');
    const prev = best.get(o.Anyo);
    if (prev === undefined || fecha > prev.fecha) best.set(o.Anyo, { fecha, valor: o.Valor });
  }
  return new Map([...best].map(([anio, b]) => [anio, b.valor]));
}

/** Clave de una celda: sexo, edad inicial y edad final («+» si es un grupo abierto). */
export const claveDe = (sexo: Sexo, inicio: number, fin: number | undefined): string => `${sexo}|${String(inicio)}|${fin === undefined ? '+' : String(fin)}`;

/**
 * Valores por año de cada serie que es un sexo y una edad, por su clave. Las series con la misma clave (la misma tabla
 * pedida para el primer y para el último año) se juntan.
 */
export function celdasDe(series: Serie[]): Map<string, Map<number, number>> {
  const celdas = new Map<string, Map<number, number>>();
  for (const s of series) {
    const nombre = String(s.Nombre);
    const edad = edadDe(nombre);
    const sexo = sexoDe(nombre);
    if (edad === undefined || sexo === undefined) continue;
    const clave = claveDe(sexo, edad.inicio, edad.fin);
    celdas.set(clave, new Map([...(celdas.get(clave) ?? []), ...porAnio(s.Data ?? [])]));
  }
  return celdas;
}

/** Años con algún dato, de menor a mayor. */
export function aniosDe(celdas: Map<string, Map<number, number>>): number[] {
  return [...new Set([...celdas.values()].flatMap((m) => [...m.keys()]))].sort((a, b) => a - b);
}

/**
 * Años con alguna observación de un sexo y una edad, de menor a mayor, aunque su valor llegue vacío: así el selector sigue
 * ofreciendo un año cuyos datos fallan, y elegirlo da el aviso de la capa de datos (nunca se inventan sus cifras).
 */
export function aniosObservados(series: Serie[]): number[] {
  const conEdad = series.filter((s) => edadDe(String(s.Nombre)) !== undefined && sexoDe(String(s.Nombre)) !== undefined);
  const anios = conEdad.flatMap((s) => (s.Data ?? []).map((o) => o.Anyo).filter((a): a is number => typeof a === 'number'));
  return [...new Set(anios)].sort((a, b) => a - b);
}

/** Primer y último año con algún dato; lanza si no hay dos años distintos. */
export function extremos(celdas: Map<string, Map<number, number>>): [number, number] {
  const anios = aniosDe(celdas);
  const primero = anios[0];
  const ultimo = anios[anios.length - 1];
  if (primero === undefined || ultimo === undefined || primero === ultimo) throw new Error('La tabla de población no trae dos años');
  return [primero, ultimo];
}

/**
 * Último grupo: el grupo abierto («N y más años») más alto que el INE publica para los dos sexos en los dos años, con N
 * múltiplo de 5; lanza si no hay ninguno.
 */
export function tope(celdas: Map<string, Map<number, number>>, anios: number[]): number {
  const abiertos = [...celdas.keys()].filter((k) => k.endsWith('|+')).map((k) => Number(k.split('|')[1]));
  const comunes = abiertos.filter((n) => n % 5 === 0 && (['hombres', 'mujeres'] as const).every((s) => anios.every((a) => celdas.get(claveDe(s, n, undefined))?.has(a) === true)));
  if (comunes.length === 0) throw new Error('La tabla de población no trae el último grupo de edad de los dos años');
  return Math.max(...comunes);
}

const faltan = (): Error => new Error('La tabla de población no trae todos los grupos de edad de los dos sexos');

/** Valor de un grupo de 5 años: el del grupo si el INE lo publica y, si no, la suma de sus cinco edades simples. */
export function valorGrupo(celdas: Map<string, Map<number, number>>, sexo: Sexo, inicio: number, anio: number): number {
  const grupo = celdas.get(claveDe(sexo, inicio, inicio + 4))?.get(anio);
  if (grupo !== undefined) return grupo;
  let suma = 0;
  for (let edad = inicio; edad < inicio + 5; edad++) {
    const v = celdas.get(claveDe(sexo, edad, edad))?.get(anio);
    if (v === undefined) throw faltan();
    suma += v;
  }
  return suma;
}

/** Valor del grupo abierto (lo publica el INE: `tope` ya lo ha comprobado). */
const valorAbierto = (celdas: Map<string, Map<number, number>>, sexo: Sexo, inicio: number, anio: number): number => Number(celdas.get(claveDe(sexo, inicio, undefined))?.get(anio));

/** Qué pirámide se quiere: el territorio (por defecto España) y los dos años (por defecto, el primero y el último). */
export interface OpcionesPiramide {
  territorio?: string;
  anios?: [number, number];
}

/** Los dos años pedidos si son distintos y están en los datos; lanza si no. */
export function aniosPedidos(anios: [number, number], disponibles: number[]): [number, number] {
  if (anios[0] === anios[1]) throw new Error('Los dos años han de ser distintos');
  if (!anios.every((a) => disponibles.includes(a))) throw new Error('La tabla de población no trae el año pedido');
  return anios;
}

/**
 * Pirámide de un territorio con el primer y el último año: grupos de 5 años desde 0-4 hasta el último grupo abierto que el INE
 * publica en los dos años («85+»). Lanza si faltan datos (nunca se inventan).
 */
export function piramideOf(series: Serie[], fuente: { nombre: string; url: string }, dia: string, opciones: OpcionesPiramide = {}): Piramide {
  const celdas = celdasDe(series);
  const disponibles = aniosObservados(series);
  const anios = opciones.anios === undefined ? extremos(celdas) : aniosPedidos(opciones.anios, disponibles);
  const ultimo = tope(celdas, anios);
  const fila = (grupo: string, valor: (s: Sexo, a: number) => number): GrupoEdad => ({
    grupo,
    hombres: [valor('hombres', anios[0]), valor('hombres', anios[1])],
    mujeres: [valor('mujeres', anios[0]), valor('mujeres', anios[1])],
  });
  const grupos: GrupoEdad[] = [];
  for (let inicio = 0; inicio < ultimo; inicio += 5) grupos.push(fila(`${String(inicio)}-${String(inicio + 4)}`, (s, a) => valorGrupo(celdas, s, inicio, a)));
  grupos.push(fila(`${String(ultimo)}+`, (s, a) => valorAbierto(celdas, s, ultimo, a)));
  return { territorio: opciones.territorio ?? 'España', unidad: 'personas', fuente: fuente.nombre, fuente_url: fuente.url, fecha_descarga: dia, anios, anios_disponibles: disponibles, grupos };
}
