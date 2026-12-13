export type YearMap = Map<number, number>;

export interface Obs {
  Fecha?: string;
  Anyo?: number;
  Valor?: number;
  Periodo?: { Codigo?: string; Nombre?: string };
}

/** Media por año de las observaciones (las mensuales y trimestrales se promedian). */
export function yearMap(data: Obs[]): YearMap {
  const sums = new Map<number, { s: number; n: number }>();
  for (const o of data) {
    if (typeof o.Anyo !== 'number' || typeof o.Valor !== 'number') continue;
    const acc = sums.get(o.Anyo) ?? { s: 0, n: 0 };
    sums.set(o.Anyo, { s: acc.s + o.Valor, n: acc.n + 1 });
  }
  return new Map([...sums].map(([y, a]) => [y, a.s / a.n]));
}
