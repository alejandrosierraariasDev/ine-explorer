import { describe, expect, it } from 'vitest';
import { ETIQUETAS_QUINQUENALES, fakePoblacionFiltrada, quinquenalServida, type ValorCelda } from '../tests/fake-poblacion.js';
import { downloadPiramide } from './piramide-data.js';
import { pirFrase } from './piramide-view.js';

// FACT-77: la fuente sirve datos de 2002 a 2026 aunque la tabla diga en sus metadatos que empieza en 1971, y filtra el
// paso 5 como el MCP real (nult: las últimas; date: el rango). Los años de la pirámide salen de los datos que llegan.

const base: ValorCelda = (g, s, a) => 100000 + g * 10 + s + (a - 2000);
/** 30-34 es el más poblado en 2002 y 45-49 en 2026. */
const ejemplo: ValorCelda = (g, s, a) => base(g, s, a) + ((a === 2002 && g === 6) || (a === 2026 && g === 9) ? 50000 : 0);
/** En 2026 40-44 y 45-49 empatan en el máximo. */
const empate: ValorCelda = (g, s, a) => (a === 2026 && (g === 8 || g === 9) ? 300000 : ejemplo(g, s, a));

describe('pirámide con la serie que sirve la fuente', () => {
  it('toma como años el primero y el último que llegan (2002 y 2026), con sus 21 grupos', async () => {
    const fake = fakePoblacionFiltrada(() => quinquenalServida(ejemplo));
    const p = await downloadPiramide({ url: 'u', fetcher: fake.fetcher }, new Date('2026-12-26T10:00:00Z'));
    expect(fake.args[4]?.requests).toEqual([
      { table_id: '31304', tv: expect.any(Array) as unknown, nult: 1 },
      { table_id: '31304', tv: expect.any(Array) as unknown, date: '19000101:' },
    ]);
    expect(p.anios).toEqual([2002, 2026]);
    expect(p.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_QUINQUENALES);
    expect(p.grupos[9]).toEqual({ grupo: '45-49', hombres: [100092, 150116], mujeres: [100093, 150117] });
    expect(p.grupos[20]).toEqual({ grupo: '100+', hombres: [100202, 100226], mujeres: [100203, 100227] });
    expect(pirFrase(p)).toBe('En España, en 2026 el grupo más poblado es 45-49, frente a 30-34 en 2002.');
    expect(fake.descargas()).toBe(1);
  });
  it('con 40-44 y 45-49 empatados en 2026 la frase nombra 40-44', async () => {
    const fake = fakePoblacionFiltrada(() => quinquenalServida(empate));
    const p = await downloadPiramide({ url: 'u', fetcher: fake.fetcher });
    expect(p.grupos[8]?.mujeres).toEqual([100083, 300000]);
    expect(pirFrase(p)).toBe('En España, en 2026 el grupo más poblado es 40-44, frente a 30-34 en 2002.');
  });
});
