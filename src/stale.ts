const DAY_MS = 86_400_000;

/** true si alguna fecha legible está a más de `maxAgeDays` de `now`. */
export function isStale(fechas: (string | undefined)[], now: Date, maxAgeDays = 365): boolean {
  return fechas.some((f) => {
    if (f === undefined) return false;
    const t = Date.parse(f);
    return !Number.isNaN(t) && now.getTime() - t > maxAgeDays * DAY_MS;
  });
}
