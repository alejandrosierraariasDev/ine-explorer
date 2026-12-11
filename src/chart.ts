import type { YearMap } from './points.js';

export interface ChartSeries {
  name: string;
  values: number[];
}

export interface ChartData {
  years: number[];
  series: ChartSeries[];
}

/** Años comunes de ambas series, con cada una en base 100 en el primer año común. */
export function chartData(ipc: YearMap, salarios: YearMap): ChartData | undefined {
  const years = [...ipc.keys()].filter((y) => salarios.has(y)).sort((a, b) => a - b);
  const first = years[0];
  if (first === undefined) return undefined;
  const base = (m: YearMap, name: string): ChartSeries => {
    const b = Number(m.get(first));
    return { name, values: years.map((y) => (Number(m.get(y)) / b) * 100) };
  };
  const series = [base(ipc, 'IPC'), base(salarios, 'salarios')];
  if (series.some((s) => s.values.some((v) => !Number.isFinite(v)))) return undefined;
  return { years, series };
}
