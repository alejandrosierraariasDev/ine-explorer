/**
 * Ocupados por sector de partida (España): la muestra grabada que publica la web estática
 * (public/data/ocupados-sector/espana.json), leída una sola vez al cargar el módulo. La carpeta se busca junto al código
 * (un nivel por encima de src/ o de dist/), como las fuentes. Es el dato de partida de la app si el INE no da los
 * ocupados (o tarda): nunca cifras escritas a mano.
 */
import { readFileSync } from 'node:fs';
import { SECTORES, type Ocupados } from './ocupados.js';

/** Texto de la muestra grabada. */
export const MUESTRA_OCUPADOS: string = readFileSync(new URL('../public/data/ocupados-sector/espana.json', import.meta.url), 'utf8');

/** ¿Es una fila con su trimestre y la cifra de los 4 sectores? */
function esFila(fila: unknown): boolean {
  const f = fila as Record<string, unknown>;
  return typeof f.periodo === 'string' && SECTORES.every((s) => typeof f[s.id] === 'number');
}

/** Los ocupados de un texto JSON; lanza si no trae ningún trimestre o alguno no está completo (nunca se inventan datos). */
export function ocupadosDe(texto: string): Ocupados {
  const o = JSON.parse(texto) as Ocupados;
  const datos: unknown[] = Array.isArray(o.datos) ? o.datos : [];
  if (datos.length === 0 || !datos.every(esFila)) throw new Error('La muestra grabada de los ocupados por sector no trae trimestres completos');
  return o;
}

/** Dato de partida de los ocupados por sector de España: la muestra grabada (rechaza si no es válida). */
export function ocupadosGrabado(texto: string = MUESTRA_OCUPADOS): Promise<Ocupados> {
  return Promise.resolve().then(() => ocupadosDe(texto));
}
