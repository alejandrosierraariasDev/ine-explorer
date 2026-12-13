import type { Obs } from './points.js';

export interface Period {
  label: string;
  iso: string;
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const QUARTERS = ['primer', 'segundo', 'tercer', 'cuarto'];

/** Observación con la `Fecha` más reciente. */
export function latest(data: Obs[]): Obs | undefined {
  const dated = data.filter((o) => typeof o.Fecha === 'string' && typeof o.Anyo === 'number');
  return dated.reduce<Obs | undefined>((best, o) => (best === undefined || Date.parse(String(o.Fecha)) > Date.parse(String(best.Fecha)) ? o : best), undefined);
}

/** Periodo legible («octubre 2025», «tercer trimestre 2025») y su forma ISO («2025-10», «2025-T3»). */
export function describePeriod(o: Obs): Period | undefined {
  const name = o.Periodo?.Nombre ?? '';
  const year = o.Anyo;
  if (year === undefined) return undefined;
  const q = /^T([1-4])$/.exec(name);
  if (q) return { label: `${QUARTERS[Number(q[1]) - 1]} trimestre ${year}`, iso: `${year}-T${q[1]}` };
  const m = /^M(\d{1,2})$/.exec(name);
  const month = Number(m?.[1]);
  if (m && month >= 1 && month <= 12) return { label: `${MONTHS[month - 1]} ${year}`, iso: `${year}-${String(month).padStart(2, '0')}` };
  return { label: `${name} ${year}`.trim(), iso: String(year) };
}
