import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { serieGrabada } from '../../src/grabado.js';
import { PORTADA_IPC_SCRIPT } from '../../src/ipc-portada-page.js';
import { puntos } from '../../src/relaciones-view.js';
import { contractErrors, SERIE_PATH, type Serie } from '../../src/serie.js';

// FACT-55: la web publicada lleva la respuesta precalculada de «serie» (public/ se copia a dist). Así el gráfico del
// IPC de la portada tiene datos aunque la construcción no tenga INE_MCP_URL; con ella, la build la sobrescribe.
// Es la variación anual calculada con el índice general de las respuestas grabadas del MCP del INE.
const JSON_TEXT = readFileSync(new URL(`../../public${SERIE_PATH}`, import.meta.url), 'utf8');
const SERIE = JSON.parse(JSON_TEXT) as Serie;

describe('respuesta precalculada de «serie» en la web publicada', () => {
  it('está en la ruta que pide el script de la portada', () => {
    expect(PORTADA_IPC_SCRIPT).toContain(JSON.stringify(SERIE_PATH.slice(1)));
  });

  it('cumple el contrato documentado de «serie»', () => {
    expect(contractErrors(SERIE)).toEqual([]);
    expect(SERIE.datos.length).toBeGreaterThan(0);
    expect(SERIE.desde).toBe(SERIE.datos[0]?.periodo);
    expect(SERIE.hasta).toBe(SERIE.datos.at(-1)?.periodo);
  });

  it('es exactamente la variación anual calculada con las respuestas grabadas del MCP (scripts/serie-grabada.mjs)', () => {
    expect(JSON_TEXT).toBe(`${JSON.stringify(serieGrabada(), null, 2)}\n`);
  });

  it('son variaciones anuales en %, no el nivel del índice (que ronda 100)', () => {
    expect(SERIE.unidad).toBe('%');
    expect(SERIE.datos.every((d) => Math.abs(d.valor) < 20)).toBe(true);
  });

  it('el script del gráfico la lee como puntos ordenados, uno por periodo', () => {
    const p = puntos(SERIE);
    expect(p.map((d) => d.periodo)).toEqual(SERIE.datos.map((d) => d.periodo));
    expect(p.map((d) => d.valor)).toEqual(SERIE.datos.map((d) => d.valor));
  });
});
