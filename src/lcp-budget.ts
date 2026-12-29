/** Presupuesto de LCP de la portada: lógica pura que usa scripts/lcp-budget.mjs en la integración continua. */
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
  const mid = Math.floor(v.length / 2);
  const m = v[mid];
  if (m === undefined) throw new Error('No hay ninguna medición de LCP');
  return v.length % 2 === 1 ? m : ((v[mid - 1] ?? m) + m) / 2;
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
