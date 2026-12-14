import type { SeriesSource } from './source.js';

const DAY_MS = 86_400_000;

/** true si alguna fecha legible está a más de `maxAgeDays` de `now`. */
export function isStale(fechas: (string | undefined)[], now: Date, maxAgeDays = 365): boolean {
  return fechas.some((f) => f !== undefined && now.getTime() - Date.parse(f) > maxAgeDays * DAY_MS);
}

export function latestLabel(sources: SeriesSource[]): string | undefined {
  const dated = sources.filter((s) => s.updated !== undefined && s.period !== undefined);
  dated.sort((a, b) => Date.parse(String(b.updated)) - Date.parse(String(a.updated)));
  return dated[0]?.period?.label;
}
