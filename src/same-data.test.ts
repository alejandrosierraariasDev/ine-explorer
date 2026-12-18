import { describe, expect, it } from 'vitest';
import { after, beforeRedesign, dataOf, DATASET_NAMES } from '../tests/baseline.js';

/**
 * REQ-DIS-9: el rediseño visual no cambia ningún dato. La portada de antes es la de `dev` (commit dc2f539) generada
 * con los mismos datos grabados y la misma fecha (tests/baseline.ts); la de ahora se genera aquí. Se compara con dos
 * juegos de datos: el grabado de siempre (2024–2026) y la serie larga real (2018–2026), que es la que se publica.
 */
describe.each(DATASET_NAMES)('mismos datos que antes del rediseño (serie %s)', (dataset) => {
  const old = dataOf(beforeRedesign(dataset));

  it('la cifra clave, la frase y el título del gráfico son idénticos', async () => {
    const now = dataOf(await after(dataset));
    expect(old.keyFigure).toMatch(/^[+−-]\d+,\d %$/);
    expect(now.keyFigure).toBe(old.keyFigure);
    expect(old.description).toMatch(/^Entre \d{4} y \d{4}, los salarios han /);
    expect(now.description).toBe(old.description);
    expect(now.chartTitle).toBe(old.chartTitle);
    expect(now.title).toBe(old.title);
  });

  it('la tabla tiene los mismos años y las mismas cifras de IPC y de salarios', async () => {
    const now = dataOf(await after(dataset));
    expect(old.columns).toEqual(['Año', 'IPC', 'Salarios']);
    expect(old.rows.length).toBeGreaterThanOrEqual(3);
    for (const row of old.rows) expect(row).toMatch(/^\d{4} \d+,\d \d+,\d$/);
    expect(now.columns).toEqual(old.columns);
    expect(now.rows).toEqual(old.rows);
    expect(now.caption).toBe(old.caption);
  });

  it('el gráfico dibuja los mismos puntos, con los mismos nombres accesibles', async () => {
    const now = dataOf(await after(dataset));
    expect(old.points).toHaveLength(old.rows.length * 2);
    expect(now.points).toEqual(old.points);
    expect(old.names.length).toBeGreaterThan(old.points.length);
    expect(now.names).toEqual(old.names);
  });

  it('las fichas de las fuentes y el pie dicen lo mismo', async () => {
    const now = dataOf(await after(dataset));
    expect(old.sources).toContain('Índice de Precios de Consumo (IPC)');
    expect(old.sources).toContain('Encuesta Trimestral de Coste Laboral (ETCL)');
    expect(now.sources).toBe(old.sources);
    expect(old.footer).toContain('Instituto Nacional de Estadística (INE)');
    expect(now.footer).toBe(old.footer);
  });
});

describe('juegos de datos de la comparación', () => {
  it('el grabado va de 2024 a 2026 y la serie larga, como la portada publicada, de 2018 a 2026', () => {
    const years = (dataset: 'grabada' | 'larga'): string[] => dataOf(beforeRedesign(dataset)).rows.map((r) => r.slice(0, 4));
    expect(years('grabada')).toEqual(['2024', '2025', '2026']);
    expect(years('larga')).toEqual(['2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026']);
  });
  it('la cifra clave de cada juego es la que daba `dev` con esos datos', () => {
    expect(dataOf(beforeRedesign('grabada')).keyFigure).toBe('+0,8 %');
    expect(dataOf(beforeRedesign('larga')).keyFigure).toBe('+0,2 %');
  });
});
