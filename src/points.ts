export type YearMap = Map<number, number>;

const YEAR_KEYS = ['Anyo', 'anyo', 'year', 'Year', 'Año', 'año', 'periodo', 'Periodo'];
const VALUE_KEYS = ['Valor', 'valor', 'value', 'Value'];

export function toNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const n = Number(v.replace(',', '.'));
  return v.trim() === '' || !Number.isFinite(n) ? undefined : n;
}

function pick(o: Record<string, unknown>, keys: string[]): unknown {
  const k = keys.find((key) => key in o);
  return k === undefined ? undefined : o[k];
}

function asPoint(o: unknown): [number, number] | undefined {
  if (typeof o !== 'object' || o === null) return undefined;
  const rec = o as Record<string, unknown>;
  const y = toNumber(pick(rec, YEAR_KEYS));
  const v = toNumber(pick(rec, VALUE_KEYS));
  return y === undefined || v === undefined ? undefined : [Math.trunc(y), v];
}

export function directPoints(x: unknown[]): Array<[number, number]> {
  return x.map(asPoint).filter((p): p is [number, number] => p !== undefined);
}

function findPoints(x: unknown): Array<[number, number]> {
  if (Array.isArray(x)) {
    const direct = directPoints(x);
    if (direct.length > 0) return direct;
    return x.map(findPoints).find((p) => p.length > 0) ?? [];
  }
  if (typeof x === 'object' && x !== null) {
    return Object.values(x).map(findPoints).find((p) => p.length > 0) ?? [];
  }
  return [];
}

/** Valores por año; si hay varios en un año (series mensuales) se promedian. */
export function extractYearMap(data: unknown): YearMap {
  return average(findPoints(data));
}

export function average(points: Array<[number, number]>): YearMap {
  const sums = new Map<number, { s: number; n: number }>();
  for (const [y, v] of points) {
    const acc = sums.get(y) ?? { s: 0, n: 0 };
    sums.set(y, { s: acc.s + v, n: acc.n + 1 });
  }
  return new Map([...sums].map(([y, a]) => [y, a.s / a.n]));
}

const ID_KEYS = ['Id', 'id', 'Codigo', 'codigo', 'Cod', 'cod'];

export function idOf(o: Record<string, unknown>): string | undefined {
  const id = pick(o, ID_KEYS);
  return typeof id === 'string' || typeof id === 'number' ? String(id) : undefined;
}

/** Lista devuelta por el MCP (directa o dentro de un objeto). */
export function listOf(data: unknown): unknown[] {
  return (Array.isArray(data) ? (data as unknown[]) : findList(data)) ?? [];
}

function findList(x: unknown): unknown[] | undefined {
  if (typeof x !== 'object' || x === null) return undefined;
  return Object.values(x).find(Array.isArray);
}
