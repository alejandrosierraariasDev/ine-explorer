import { periodOf, type Period } from './period.js';
import { asPoint, average, directPoints, type YearMap } from './points.js';
import { normalize, score, type Matcher } from './select.js';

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

/** La etiqueta contiene TODOS los valores pedidos. */
function hasAll(label: string, required: string[]): boolean {
  const text = normalize(label);
  return required.every((v) => text.includes(normalize(v)));
}

/** Candidatas con todos los valores pedidos; si no hay ninguna, todas. */
function narrow(found: Candidate[], required: string[]): Candidate[] {
  const matching = found.filter((c) => hasAll(c.label, required));
  return matching.length > 0 ? matching : found;
}

function bestCandidate(data: unknown, m: Matcher, required?: string[]): Candidate | undefined {
  const found: Candidate[] = [];
  collect(data, '', found);
  let best: { c: Candidate; s: number } | undefined;
  for (const c of required === undefined ? found : narrow(found, required)) {
    const s = score({ label: c.label }, m);
    if (best === undefined || s > best.s) best = { c, s };
  }
  return best?.c;
}

/** Periodo de cada registro que es un punto de la serie. */
function periodsOf(records: unknown[]): Period[] {
  return records.flatMap((r) => {
    const period = asPoint(r) === undefined ? undefined : periodOf(r as Record<string, unknown>);
    return period === undefined ? [] : [period];
  });
}

/** Un mismo periodo repetido: la lista mezcla varias series. */
function isMixed(periods: Period[]): boolean {
  return new Set(periods.map((p) => p.label)).size < periods.length;
}

/** Etiqueta del periodo más tardío de cada año. */
function lastLabels(periods: Period[]): Map<number, string> {
  const sorted = [...periods].sort((a, b) => a.rank - b.rank);
  return new Map(sorted.map((p) => [p.year, p.label]));
}

export interface SeriesWithPeriods {
  map: YearMap;
  lastByYear: Map<number, string>;
}

/**
 * Serie por año de la candidata que mejor encaja (empate: la primera), con el periodo del último dato de cada año.
 * Si alguna candidata contiene TODOS los valores de `required`, se elige solo entre esas.
 * Si la candidata repite un periodo (mezcla de series), no se dibuja nada.
 */
export function extractSeriesWithPeriods(data: unknown, m: Matcher, required?: string[]): SeriesWithPeriods {
  const c = bestCandidate(data, m, required);
  const periods = c === undefined ? [] : periodsOf(c.records);
  if (c === undefined || isMixed(periods)) return { map: new Map<number, number>(), lastByYear: new Map<number, string>() };
  return { map: average(c.points), lastByYear: lastLabels(periods) };
}

/** Serie por año de la candidata que mejor encaja con el matcher (empate: la primera). */
export function extractSeries(data: unknown, m: Matcher): YearMap {
  return extractSeriesWithPeriods(data, m).map;
}
