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
  const [first, ...rest] = rows;
  if (first === undefined) return undefined;
  const last = rest.pop() ?? first;
  if (first.wage === 0 || first.index === 0 || last.index === 0) return undefined;
  const change = (last.wage / first.wage / (last.index / first.index) - 1) * 100;
  return { first: first.year, last: last.year, change };
}

function rounded(r: Result): { negative: boolean; abs: string } {
  const value = Number(r.change.toFixed(1));
  return { negative: value < 0, abs: Math.abs(value).toFixed(1).replace('.', ',') };
}

export function sentence(r: Result): string {
  const { negative, abs } = rounded(r);
  const word = negative ? 'perdido' : 'ganado';
  return `Entre ${r.first} y ${r.last}, los salarios han ${word} un ${abs} % de poder adquisitivo frente al IPC.`;
}

export interface Figure {
  text: string;
  trend: 'gain' | 'loss';
}

/** Cifra clave con signo: «+» (ganancia, también con 0) o «−» (U+2212, pérdida). */
export function figure(r: Result): Figure {
  const { negative, abs } = rounded(r);
  return negative ? { text: `\u2212${abs} %`, trend: 'loss' } : { text: `+${abs} %`, trend: 'gain' };
}
