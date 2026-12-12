export interface Period {
  year: number;
  rank: number;
  label: string;
}

const YEAR_KEYS = ['Anyo', 'anyo', 'year', 'Year', 'Año', 'año', 'periodo', 'Periodo'];
const TEXT_KEYS = ['Periodo', 'periodo', 'Fecha', 'fecha'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const QUARTERS = ['primer', 'segundo', 'tercer', 'cuarto'];
const HALF_DAY_MS = 12 * 3600 * 1000;
const ANNUAL_RANK = 13;
const FK_FIRST_QUARTER = 19;

function num(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string' || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function firstNum(rec: Record<string, unknown>, keys: string[]): number | undefined {
  for (const k of keys) {
    const n = num(rec[k]);
    if (n !== undefined) return Math.trunc(n);
  }
  return undefined;
}

const annual = (year: number): Period => ({ year, rank: ANNUAL_RANK, label: String(year) });

function month(year: number, m: number): Period | undefined {
  if (!Number.isInteger(m) || m < 1 || m > 12) return undefined;
  return { year, rank: m, label: `${String(MONTHS[m - 1])} de ${year}` };
}

function quarter(year: number, q: number): Period | undefined {
  if (!Number.isInteger(q) || q < 1 || q > 4) return undefined;
  return { year, rank: q * 3, label: `${String(QUARTERS[q - 1])} trimestre de ${year}` };
}

function fromCode(year: number, code: number): Period | undefined {
  return code >= FK_FIRST_QUARTER ? quarter(year, code - FK_FIRST_QUARTER + 1) : month(year, code);
}

function fromString(s: string): Period | undefined {
  const t = s.trim();
  const m = /^(\d{4})M(\d{1,2})$/i.exec(t);
  if (m) return month(Number(m[1]), Number(m[2]));
  const q = /^(\d{4})T(\d)$/i.exec(t);
  if (q) return quarter(Number(q[1]), Number(q[2]));
  const q2 = /^T(\d)\s+(\d{4})$/i.exec(t);
  if (q2) return quarter(Number(q2[2]), Number(q2[1]));
  const iso = /^(\d{4})-(\d{2})-\d{2}/.exec(t);
  return iso ? month(Number(iso[1]), Number(iso[2])) : undefined;
}

function fromEpoch(ms: number): Period | undefined {
  const d = new Date(ms + HALF_DAY_MS);
  return Number.isNaN(d.getTime()) ? undefined : month(d.getUTCFullYear(), d.getUTCMonth() + 1);
}

function fromValue(v: unknown): Period | undefined {
  if (typeof v === 'string') return fromString(v);
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) >= 1e9 ? fromEpoch(v) : undefined;
}

function fromText(rec: Record<string, unknown>): Period | undefined {
  for (const k of TEXT_KEYS) {
    const p = fromValue(rec[k]);
    if (p) return p;
  }
  return undefined;
}

/** Periodo (mes, trimestre o año) de un registro del INE; `undefined` si no hay ni año. */
export function periodOf(rec: Record<string, unknown>): Period | undefined {
  const year = firstNum(rec, YEAR_KEYS);
  const code = num(rec.FK_Periodo);
  const coded = year !== undefined && code !== undefined ? fromCode(year, code) : undefined;
  if (coded) return coded;
  const text = fromText(rec);
  if (text) return text;
  return year === undefined ? undefined : annual(year);
}
