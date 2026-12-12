import { periodOf } from './period.js';
import { asPoint, average, directPoints, type YearMap } from './points.js';
import { score, type Matcher } from './select.js';

interface Candidate {
  label: string;
  points: Array<[number, number]>;
  records: unknown[];
}

function labelOf(o: Record<string, unknown>): string {
  return Object.values(o)
    .filter((v) => typeof v === 'string')
    .join(' ');
}

function collect(x: unknown, label: string, out: Candidate[]): void {
  if (Array.isArray(x)) {
    const points = directPoints(x);
    if (points.length > 0) out.push({ label, points, records: x });
    else x.forEach((item) => collect(item, label, out));
    return;
  }
  if (typeof x !== 'object' || x === null) return;
  const rec = x as Record<string, unknown>;
  const own = labelOf(rec);
  for (const [k, v] of Object.entries(rec)) collect(v, `${label} ${own} ${k}`, out);
}

function bestCandidate(data: unknown, m: Matcher): Candidate | undefined {
  const found: Candidate[] = [];
  collect(data, '', found);
  let best: { c: Candidate; s: number } | undefined;
  for (const c of found) {
    const s = score({ label: c.label }, m);
    if (best === undefined || s > best.s) best = { c, s };
  }
  return best?.c;
}

/** Etiqueta del periodo más tardío de cada año entre los registros. */
function lastLabels(records: unknown[]): Map<number, string> {
  const periods: Array<{ year: number; rank: number; label: string }> = [];
  for (const r of records) {
    const pt = asPoint(r);
    const period = pt === undefined ? undefined : periodOf(r as Record<string, unknown>);
    if (period !== undefined) periods.push(period);
  }
  periods.sort((a, b) => a.rank - b.rank);
  return new Map(periods.map((p) => [p.year, p.label]));
}

export interface SeriesWithPeriods {
  map: YearMap;
  lastByYear: Map<number, string>;
}

/** Serie por año de la candidata que mejor encaja (empate: la primera), con el periodo del último dato de cada año. */
export function extractSeriesWithPeriods(data: unknown, m: Matcher): SeriesWithPeriods {
  const c = bestCandidate(data, m);
  if (c === undefined) return { map: new Map<number, number>(), lastByYear: new Map<number, string>() };
  return { map: average(c.points), lastByYear: lastLabels(c.records) };
}

/** Serie por año de la candidata que mejor encaja con el matcher (empate: la primera). */
export function extractSeries(data: unknown, m: Matcher): YearMap {
  return extractSeriesWithPeriods(data, m).map;
}
