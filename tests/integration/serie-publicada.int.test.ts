import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMPARAR } from '../../src/comparar-snapshot.js';
import { PORTADA_SERIE_SCRIPT } from '../../src/portada-estatica.js';
import { puntos } from '../../src/relaciones-view.js';
import { contractErrors, SERIE_PATH, type Serie } from '../../src/serie.js';

// FACT-55: la web publicada lleva la respuesta precalculada de «serie» (public/ se copia a dist). Así el gráfico del
// IPC de la portada tiene datos aunque la construcción no tenga INE_MCP_URL; con ella, la build la sobrescribe.
const JSON_TEXT = readFileSync(new URL(`../../public${SERIE_PATH}`, import.meta.url), 'utf8');
const SERIE = JSON.parse(JSON_TEXT) as Serie;

describe('respuesta precalculada de «serie» en la web publicada', () => {
  it('está en la ruta que pide el script de la portada', () => {
    expect(PORTADA_SERIE_SCRIPT).toContain(JSON.stringify(SERIE_PATH.slice(1)));
  });

  it('cumple el contrato documentado de «serie»', () => {
    expect(contractErrors(SERIE)).toEqual([]);
    expect(SERIE.datos.length).toBeGreaterThan(0);
    expect(SERIE.desde).toBe(SERIE.datos[0]?.periodo);
    expect(SERIE.hasta).toBe(SERIE.datos.at(-1)?.periodo);
  });

  it('trae los mismos periodos y valores de España que «comparar» (la misma descarga del INE)', () => {
    const espana = COMPARAR.territorios.find((t) => t.codigo === 'espana');
    expect(SERIE.datos).toEqual(espana?.datos);
    expect(SERIE.fuente).toBe(COMPARAR.fuente);
  });

  it('el script del gráfico la lee como puntos ordenados, uno por periodo', () => {
    const p = puntos(SERIE);
    expect(p.map((d) => d.periodo)).toEqual(SERIE.datos.map((d) => d.periodo));
    expect(p.map((d) => d.valor)).toEqual(SERIE.datos.map((d) => d.valor));
  });
});
