import { idOf, listOf } from './points.js';

export interface Matcher {
  want: RegExp[];
  avoid: RegExp[];
}

export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function textOf(o: Record<string, unknown>): string {
  const parts = Object.values(o).filter((v) => typeof v === 'string' || typeof v === 'number');
  return normalize(parts.join(' '));
}

function count(text: string, res: RegExp[]): number {
  return res.filter((re) => re.test(text)).length;
}

export function score(o: Record<string, unknown>, m: Matcher): number {
  const text = textOf(o);
  return count(text, m.want) - 2 * count(text, m.avoid);
}

/** Elemento de la lista que mejor encaja con la serie (empate: el primero). */
export function bestItem(data: unknown, m: Matcher): { id: string; item: Record<string, unknown> } | undefined {
  let best: { id: string; item: Record<string, unknown>; s: number } | undefined;
  for (const item of listOf(data)) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const id = idOf(rec);
    if (id === undefined) continue;
    const s = score(rec, m);
    if (best === undefined || s > best.s) best = { id, item: rec, s };
  }
  return best;
}

/** Id del elemento de la lista que mejor encaja con la serie (empate: el primero). */
export function bestId(data: unknown, m: Matcher): string | undefined {
  return bestItem(data, m)?.id;
}

const IPC_OWN = [/\bipc\b/, /consumo/];
const SAL_OWN = [/salari/, /\beaes\b/, /ganancia/, /trabajador/];

export const MATCHERS: Record<'ipc' | 'salarios', Matcher> = {
  ipc: { want: [...IPC_OWN, /general/, /media anual/, /nacional/, /indice/], avoid: [
      ...SAL_OWN,
      /grupo|subgrupo|rubrica/,
      /alimentos|bebidas|vestido|calzado|vivienda|menaje|sanidad|transporte/,
      /comunicaciones|ocio|cultura|ensenanza|hoteles|restaurantes|subyacente|energetic|especial/,
      /variacion|tasa/,
    ] },
  salarios: { want: [/media anual/, /nacional/, /ambos sexos/, /total/, ...SAL_OWN], avoid: [
      ...IPC_OWN,
      /comunidad|ccaa|provincia/,
      /andalucia|aragon|asturias|balears|canarias|cantabria|castilla|cataluna|comunitat|valenciana/,
      /extremadura|galicia|madrid|murcia|navarra|pais vasco|rioja|ceuta|melilla/,
      /mujeres|hombres|sector|ocupacion|actividad/,
    ] },
};
