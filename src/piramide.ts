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
  grupos: GrupoEdad[];
}

/** Una serie de la tabla: su nombre («Total Nacional. Hombres. 0-4 años.») y sus observaciones. */
export interface Serie {
  Nombre?: string;
  Data?: Obs[];
}

const esDigito = (c: string | undefined): boolean => c !== undefined && /\d/.test(c);

/** Fin (exclusivo) de la cifra que empieza en `i`. */
function finCifra(t: string, i: number): number {
  let j = i;
  while (esDigito(t[j])) j++;
  return j;
}

/** Salta un espacio opcional. */
const sinEspacio = (t: string, i: number): number => (t[i] === ' ' ? i + 1 : i);

/** Lo que sigue a la edad inicial: «-M», «a M» (fin del rango), «y más» (abierto) o nada que sirva. */
function finDeGrupo(t: string, i: number): { fin?: string; abierto: boolean } | undefined {
  const k = sinEspacio(t, i);
  if (/^y m[áa]s/i.test(t.slice(k, k + 5))) return { abierto: true };
  const c = t[k]?.toLowerCase();
  if (c !== '-' && c !== 'a') return undefined;
  const ini = sinEspacio(t, k + 1);
  const fin = finCifra(t, ini);
  return fin > ini ? { fin: t.slice(ini, fin), abierto: false } : undefined;
}

/** Edad inicial y etiqueta («0-4», «100+») del grupo de edad que nombra la serie; undefined si no es un grupo quinquenal. */
export function grupoDe(nombre: string): { inicio: number; etiqueta: string } | undefined {
  for (let i = 0; i < nombre.length; i++) {
    if (!esDigito(nombre[i])) continue;
    const fin = finCifra(nombre, i);
    const resto = finDeGrupo(nombre, fin);
    if (resto === undefined) continue;
    const inicio = Number(nombre.slice(i, fin));
    if (resto.abierto) return { inicio, etiqueta: `${inicio}+` };
    return Number(resto.fin) - inicio === 4 ? { inicio, etiqueta: `${inicio}-${resto.fin}` } : undefined;
  }
  return undefined;
}

/** Sexo de la serie por su nombre. */
export function sexoDe(nombre: string): 'hombres' | 'mujeres' | undefined {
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

interface Celda {
  inicio: number;
  etiqueta: string;
  sexo: 'hombres' | 'mujeres';
  anios: Map<number, number>;
}

/** Las series que son un sexo y un grupo de edad, con su valor por año. */
export function celdasDe(series: Serie[]): Celda[] {
  return series.flatMap((s) => {
    const nombre = String(s.Nombre ?? '');
    const g = grupoDe(nombre);
    const sexo = sexoDe(nombre);
    return g === undefined || sexo === undefined ? [] : [{ ...g, sexo, anios: porAnio(s.Data ?? []) }];
  });
}

/** Años que tienen todas las celdas, de menor a mayor. */
export function aniosComunes(celdas: Celda[]): number[] {
  const [primera, ...resto] = celdas;
  if (primera === undefined) return [];
  return [...primera.anios.keys()].filter((a) => resto.every((c) => c.anios.has(a))).sort((a, b) => a - b);
}

/** Valor de la celda de un sexo y un grupo en un año. */
function valorDe(celdas: Celda[], inicio: number, sexo: Celda['sexo'], anio: number): number {
  const v = celdas.find((c) => c.inicio === inicio && c.sexo === sexo)?.anios.get(anio);
  if (v === undefined) throw new Error('La tabla de población no trae todos los grupos de edad de los dos sexos');
  return v;
}

/** Pirámide de España con el primer y el último año que tienen todos los grupos; lanza si faltan datos (nunca se inventan). */
export function piramideOf(series: Serie[], fuente: { nombre: string; url: string }, dia: string): Piramide {
  const celdas = celdasDe(series);
  const anios = aniosComunes(celdas);
  const primero = anios[0];
  const ultimo = anios[anios.length - 1];
  if (primero === undefined || ultimo === undefined || primero === ultimo) throw new Error('La tabla de población no trae dos años');
  const inicios = [...new Set(celdas.map((c) => c.inicio))].sort((a, b) => a - b);
  const grupos = inicios.map((inicio) => ({
    grupo: String(celdas.find((c) => c.inicio === inicio)?.etiqueta),
    hombres: [valorDe(celdas, inicio, 'hombres', primero), valorDe(celdas, inicio, 'hombres', ultimo)] as [number, number],
    mujeres: [valorDe(celdas, inicio, 'mujeres', primero), valorDe(celdas, inicio, 'mujeres', ultimo)] as [number, number],
  }));
  return { territorio: 'España', unidad: 'personas', fuente: fuente.nombre, fuente_url: fuente.url, fecha_descarga: dia, anios: [primero, ultimo], grupos };
}
