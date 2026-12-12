import type { YearMap } from './points.js';

export interface Result {
  first: number;
  last: number;
  change: number;
}

export function compute(salaries: YearMap, ipc: YearMap): Result | undefined {
  const rows = [...salaries]
    .map(([year, wage]) => ({ year, wage, index: ipc.get(year) }))
    .filter((r): r is { year: number; wage: number; index: number } => r.index !== undefined)
    .sort((a, b) => a.year - b.year);
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (first === undefined || last === undefined) return undefined;
  if (first.wage === 0 || first.index === 0 || last.index === 0) return undefined;
  const change = (last.wage / first.wage / (last.index / first.index) - 1) * 100;
  return { first: first.year, last: last.year, change };
}

export function sentence(r: Result): string {
  const rounded = Number(r.change.toFixed(1));
  const word = rounded < 0 ? 'perdido' : 'ganado';
  const figure = Math.abs(rounded).toFixed(1).replace('.', ',');
  return `Entre ${r.first} y ${r.last}, los salarios han ${word} un ${figure} % de poder adquisitivo frente al IPC.`;
}
