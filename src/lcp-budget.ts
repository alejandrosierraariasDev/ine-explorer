/** Presupuesto de LCP de la portada: lógica que usa scripts/lcp-budget.mjs (npm run check:lcp) en la integración continua. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const LCP_BUDGET_S = 2.5;

export interface LcpVerdict {
  readonly ok: boolean;
  readonly lcpS: number;
  readonly overS: number;
  readonly log: string;
  readonly message: string;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
/** Cifra en segundos con una decimal y coma decimal: 2,1 s. */
export const fmtSeconds = (s: number): string => `${round1(s).toFixed(1).replace('.', ',')} s`;

/** Milisegundos de Lighthouse (numericValue) a segundos. */
export const msToSeconds = (ms: number): number => ms / 1000;

/** Mediana de varias ejecuciones; falla si no hay ninguna cifra válida. */
export const medianLcpMs = (values: readonly number[]): number => {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  const centro = v.slice(Math.floor((v.length - 1) / 2), Math.floor(v.length / 2) + 1);
  if (centro.length === 0) throw new Error('No hay ninguna medición de LCP');
  return centro.reduce((a, b) => a + b, 0) / centro.length;
};

/** Evalúa el presupuesto: falla solo si el LCP es estrictamente mayor que 2,5 s. */
export const evaluateLcp = (lcpSeconds: number): LcpVerdict => {
  const log = `LCP de la portada (Lighthouse, móvil): ${fmtSeconds(lcpSeconds)}`;
  const overS = round1(lcpSeconds - LCP_BUDGET_S);
  const ok = lcpSeconds <= LCP_BUDGET_S;
  const message = ok
    ? ''
    : `Se superó el presupuesto de LCP de ${fmtSeconds(LCP_BUDGET_S)} por ${fmtSeconds(Math.max(overS, 0.1))}`;
  return { ok, lcpS: lcpSeconds, overS: ok ? 0 : Math.max(overS, 0.1), log, message };
};

/** Lee el LCP (ms) de un informe de Lighthouse. */
export const lcpMsOf = (lhr: unknown): number => {
  const v = (lhr as { audits?: Record<string, { numericValue?: unknown }> } | null)?.audits?.['largest-contentful-paint']?.numericValue;
  if (typeof v !== 'number') throw new Error('El informe de Lighthouse no trae el LCP');
  return v;
};

const readLhr = (file: string): number => lcpMsOf(JSON.parse(readFileSync(file, 'utf8')));

/** LCP (ms) de un informe LHR suelto o la mediana de los lhr-*.json de una carpeta. */
export const readLcpMs = (path: string): number => {
  if (statSync(path).isFile()) return readLhr(path);
  const files = readdirSync(path).filter((f) => /^lhr-.*\.json$/.test(f));
  return medianLcpMs(files.map((f) => readLhr(join(path, f))));
};

/** Ruta de entrada: argumento, luego LIGHTHOUSE_REPORT, luego .lighthouseci. */
export const lcpInputPath = (argv: readonly string[], env: Readonly<Record<string, string | undefined>>): string =>
  argv[2] ?? env['LIGHTHOUSE_REPORT'] ?? '.lighthouseci';

export interface LcpOutput {
  log(line: string): void;
  error(line: string): void;
}

/** Muestra la cifra siempre y devuelve el código de salida: 1 si se supera el presupuesto o no hay medición. */
export const runLcpCheck = (path: string, out: LcpOutput): number => {
  try {
    const v = evaluateLcp(msToSeconds(readLcpMs(path)));
    out.log(v.log);
    if (v.ok) return 0;
    out.log(v.message);
    out.error(`::error::${v.message}`);
    return 1;
  } catch (e) {
    out.error(`::error::${(e as Error).message}`);
    return 1;
  }
};
