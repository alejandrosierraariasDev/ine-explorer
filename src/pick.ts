import { average, directPoints, type YearMap } from './points.js';
import { score, type Matcher } from './select.js';

interface Candidate {
  label: string;
  points: Array<[number, number]>;
}

function labelOf(o: Record<string, unknown>): string {
  return Object.values(o)
    .filter((v) => typeof v === 'string' || typeof v === 'number')
    .join(' ');
}

function collect(x: unknown, label: string, out: Candidate[]): void {
  if (Array.isArray(x)) {
    const points = directPoints(x);
    if (points.length > 0) out.push({ label, points });
    else x.forEach((item) => collect(item, label, out));
    return;
  }
  if (typeof x !== 'object' || x === null) return;
  const rec = x as Record<string, unknown>;
  const own = labelOf(rec);
  for (const [k, v] of Object.entries(rec)) collect(v, `${label} ${own} ${k}`, out);
}

/** Serie por año de la candidata que mejor encaja con el matcher (empate: la primera). */
export function extractSeries(data: unknown, m: Matcher): YearMap {
  const found: Candidate[] = [];
  collect(data, '', found);
  let best: { c: Candidate; s: number } | undefined;
  for (const c of found) {
    const s = score({ label: c.label }, m);
    if (best === undefined || s > best.s) best = { c, s };
  }
  return best === undefined ? new Map<number, number>() : average(best.c.points);
}
