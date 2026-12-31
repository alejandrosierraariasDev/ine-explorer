import type { SeriesSource } from './source.js';

/**
 * Ficha del IPC (FACT-108): el último dato mensual y la fecha de la última modificación de su tabla en el INE, los
 * mismos de la ficha de la portada. La lee el Explorador para mostrarlos junto a la fuente del IPC (cada idioma los
 * escribe a su manera en el navegador). El texto va en el español de origen: «marzo 2024» y «19/12/2026».
 */
export const FICHA_IPC_PATH = '/data/ipc-ficha.json';

export interface FichaIpc {
  ultimo_dato?: { periodo: string; texto: string };
  actualizacion?: { fecha: string; texto: string };
}

/** Ficha de la fuente del IPC de la portada; `undefined` si no tiene ni último dato ni fecha de actualización. */
export function fichaDe(s: SeriesSource): FichaIpc | undefined {
  const { period, tableUpdated } = s;
  const ultimo = period === undefined ? {} : { ultimo_dato: { periodo: period.iso, texto: period.label } };
  const act = tableUpdated === undefined ? {} : { actualizacion: { fecha: tableUpdated.iso, texto: tableUpdated.dmy } };
  const ficha = { ...ultimo, ...act };
  return Object.keys(ficha).length === 0 ? undefined : ficha;
}

/** Cuerpo JSON de la ficha (el mismo en la app y en la web publicada); sin ficha, un objeto vacío (el Explorador no muestra nada). */
export function fichaBody(f: FichaIpc | undefined): string {
  return `${JSON.stringify(f ?? {}, null, 2)}\n`;
}
