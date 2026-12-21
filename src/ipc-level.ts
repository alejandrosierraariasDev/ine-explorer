import { yearMap, type Obs, type YearMap } from './points.js';

/**
 * Un índice de precios (base 100) nunca baja de este valor en los últimos años que pide la portada, y una tasa de
 * variación anual nunca lo alcanza: separa sin dudas una serie de niveles de una de tasas.
 */
export const RATE_LIMIT = 30;

/** Serie de la tabla del paso 5: su nombre y sus observaciones. */
export interface SeriesData {
  Nombre?: string;
  Data?: Obs[];
}

/** La serie trae tasas de variación (%), no niveles: lo dice su nombre o ningún valor llega a ser un nivel. */
export function isRateSeries(s: SeriesData): boolean {
  if (/variaci[oó]n/i.test(String(s.Nombre))) return true;
  return (s.Data ?? []).every((o) => typeof o.Valor !== 'number' || Math.abs(o.Valor) < RATE_LIMIT);
}

/**
 * Niveles anuales encadenados desde tasas de variación anual: el primer año vale 100 y cada uno sube (o baja) sobre
 * el anterior la tasa media de sus meses. La portada compara niveles; sumar tasas como si fueran niveles daría un
 * IPC que se multiplica por dos en dos años.
 */
export function levelsFromRates(rates: YearMap): YearMap {
  const out: YearMap = new Map();
  let level = 100;
  [...rates.keys()]
    .sort((a, b) => a - b)
    .forEach((y, i) => {
      if (i > 0) level *= 1 + Number(rates.get(y)) / 100;
      out.set(y, level);
    });
  return out;
}

/** Medias anuales de la serie, como niveles: tal cual si ya lo son, encadenadas si llegan como tasas. */
export function yearLevels(s: SeriesData | undefined): YearMap {
  const years = yearMap(s?.Data ?? []);
  return s !== undefined && isRateSeries(s) ? levelsFromRates(years) : years;
}
