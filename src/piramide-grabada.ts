/**
 * Pirámides de población de partida de cada territorio del selector (España y las 17 comunidades autónomas), con las
 * respuestas grabadas del MCP real del INE (servidor oficial, commit 36cba9cd): la Estadística Continua de Población a
 * 1 de enero de cuatro años, tabla 56934 (nacional) y 56940 (comunidades). Son el dato de partida de la app si el INE no
 * da la población (o tarda) y lo que publica la web estática: nunca cifras escritas a mano.
 */
import { readFileSync } from 'node:fs';
import { mcpGrabado, URL_GRABADO } from './grabado.js';
import { comunidadDe } from './ocupados.js';
import { downloadPiramide } from './piramide-data.js';
import type { Piramide } from './piramide.js';

/** Día en que se grabaron las respuestas. */
export const FECHA_GRABACION_POB_ANIOS = new Date('2026-12-29T00:00:00Z');

/** Años grabados de cada territorio (1 de enero), de menor a mayor. */
export const ANIOS_GRABADOS: readonly number[] = [1971, 1991, 2011, 2026];

/** Ficheros de las cinco respuestas de un territorio (relativos a tests/fixtures); undefined si no es un territorio. */
export function ficherosPobDe(slug: string): string[] | undefined {
  const comunes = ['pob-anios/step1.json', 'pob-anios/step2.json'];
  if (slug === 'espana') return [...comunes, 'pob-anios/espana/step3.json', 'pob-anios/espana/step4.json', 'pob-anios/espana/step5.json'];
  if (comunidadDe(slug) === undefined) return undefined;
  return [...comunes, 'pob-anios/ccaa/step3.json', 'pob-anios/ccaa/step4.json', `pob-anios/ccaa/step5/${slug}.json`];
}

const leer = (fichero: string): unknown => JSON.parse(readFileSync(new URL(`../tests/fixtures/${fichero}`, import.meta.url), 'utf8'));

/** ¿Hay respuestas grabadas de ese territorio y de esos dos años (o de los de por defecto)? */
export function hayGrabada(slug: string, anios?: readonly [number, number]): boolean {
  return ficherosPobDe(slug) !== undefined && (anios === undefined || anios.every((a) => ANIOS_GRABADOS.includes(a)));
}

/**
 * Pirámide grabada de un territorio con dos años (por defecto, el primero y el último): la misma descarga de la app,
 * contra el MCP grabado. Rechaza si el territorio no tiene respuestas grabadas o los años no están en ellas.
 */
export async function piramideGrabadaDe(slug: string, anios?: [number, number]): Promise<Piramide> {
  const ficheros = ficherosPobDe(slug);
  if (ficheros === undefined) throw new Error(`Sin respuestas grabadas de la población de ${slug}`);
  const comunidad = comunidadDe(slug);
  const consulta = comunidad === undefined ? {} : { comunidad };
  return downloadPiramide({ url: URL_GRABADO, fetcher: mcpGrabado(ficheros.map(leer)) }, FECHA_GRABACION_POB_ANIOS, anios === undefined ? consulta : { ...consulta, anios });
}

/** Dato de partida de una consulta: su pirámide grabada si la hay; undefined si no (entonces se espera al INE). */
export function semillaDe(slug: string, anios?: [number, number]): (() => Promise<Piramide>) | undefined {
  return hayGrabada(slug, anios) ? () => piramideGrabadaDe(slug, anios) : undefined;
}

/** Pares de años distintos (en los dos órdenes) de los años grabados: los de los ficheros fijos de la web estática. */
export function paresGrabados(): Array<[number, number]> {
  return ANIOS_GRABADOS.flatMap((a) => ANIOS_GRABADOS.filter((b) => b !== a).map((b): [number, number] => [a, b]));
}
