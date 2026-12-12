import { describe, expect, it } from 'vitest';
import { extractSeries, extractSeriesWithPeriods } from './pick.js';
import { MATCHERS } from './select.js';

const pts = (v: number) => [{ Anyo: 2020, Valor: v }, { Anyo: 2021, Valor: v + 1 }];

describe('extractSeries', () => {
  it('picks the best-scoring candidate regardless of order', () => {
    const data = [
      { Nombre: 'Grupo 01. Índice', Data: pts(1) },
      { Nombre: 'Índice general. Nacional. Media anual', Data: pts(10) },
    ];
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 10], [2021, 11]]));
  });
  it('keeps the first on ties', () => {
    const data = [{ Nombre: 'a', Data: pts(1) }, { Nombre: 'b', Data: pts(5) }];
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 1], [2021, 2]]));
  });
  it('uses the property name as label', () => {
    const data = { 'Grupo 01': pts(1), 'Índice general': pts(7) };
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 7], [2021, 8]]));
  });
  it('averages the periods of a year', () => {
    const data = [{ Anyo: 2020, FK_Periodo: 1, Valor: 2 }, { Anyo: 2020, FK_Periodo: 2, Valor: 4 }];
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 3]]));
  });
});

describe('extractSeries mixtures', () => {
  it('draws nothing when a flat list repeats a period (mixed series)', () => {
    const data = [{ Anyo: 2020, Valor: 2 }, { Anyo: 2021, Valor: 3 }, { Anyo: 2020, Valor: 4 }];
    const r = extractSeriesWithPeriods(data, MATCHERS.ipc);
    expect(r.map).toEqual(new Map());
    expect(r.lastByYear).toEqual(new Map());
    const monthly = [{ Anyo: 2020, FK_Periodo: 3, Valor: 1 }, { Anyo: 2020, FK_Periodo: 3, Valor: 9 }];
    expect(extractSeries(monthly, MATCHERS.ipc)).toEqual(new Map());
  });
  it('is empty without candidates', () => {
    expect(extractSeries({ a: [1, 'x', null], b: 'y' }, MATCHERS.ipc)).toEqual(new Map());
    expect(extractSeries(null, MATCHERS.ipc)).toEqual(new Map());
  });
  it('keeps the parent label when descending', () => {
    const data = { 'Índice general': { x: pts(7) }, 'Grupo 01': { x: pts(1) } };
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 7], [2021, 8]]));
  });
  it('descends into arrays without points', () => {
    const data = [[{ Nombre: 'Índice general', Data: pts(3) }], null, 5];
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 3], [2021, 4]]));
  });
  it('ignores non-string label values', () => {
    const data = [{ Nombre: 'Índice general', Notas: ['Grupo'], Data: pts(7) }, { Nombre: 'Índice', Data: pts(1) }];
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 7], [2021, 8]]));
  });
  it('starts from an empty root label', () => {
    const got = extractSeries({ x: pts(1), y: pts(5) }, { want: [/^\s*y$/], avoid: [] });
    expect(got).toEqual(new Map([[2020, 5], [2021, 6]]));
  });
  it('joins label parts with spaces', () => {
    const data = [{ Nombre: 'Índice', Data: pts(1) }, { A: 'Índice', B: 'media', C: 'anual', Data: pts(5) }];
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 5], [2021, 6]]));
  });
});

describe('extractSeriesWithPeriods', () => {
  it('labels each year with its latest period', () => {
    const data = [
      { Anyo: 2024, FK_Periodo: 12, Valor: 1 },
      { Anyo: 2025, FK_Periodo: 10, Valor: 2 },
      { Anyo: 2025, FK_Periodo: 3, Valor: 4 },
      { Anyo: 2025, FK_Periodo: 11, Valor: 'x' },
      { Anyo: 2023, Valor: 'x', FK_Periodo: 5 },
      { Valor: 5 },
      null,
    ];
    const r = extractSeriesWithPeriods(data, MATCHERS.ipc);
    expect(r.map).toEqual(new Map([[2024, 1], [2025, 3]]));
    expect(r.lastByYear).toEqual(new Map([[2024, 'diciembre de 2024'], [2025, 'octubre de 2025']]));
  });
  it('keeps records whose year only comes from a period string', () => {
    const r = extractSeriesWithPeriods([{ Periodo: '2025M10', Valor: 7 }], MATCHERS.ipc);
    expect(r.map).toEqual(new Map([[2025, 7]]));
    expect(r.lastByYear.get(2025)).toBe('octubre de 2025');
  });
  it('is empty without candidates', () => {
    const r = extractSeriesWithPeriods('x', MATCHERS.ipc);
    expect(r.map.size).toBe(0);
    expect(r.lastByYear.size).toBe(0);
  });
});

describe('extractSeriesWithPeriods with required values', () => {
  const series = [
    { Nombre: 'Total Nacional. Industria. Coste salarial total. Dato base.', Data: pts(1) },
    { Nombre: 'Total Nacional. Industria, construcción y servicios. Coste laboral total. Dato base.', Data: pts(2) },
    { Nombre: 'Total Nacional. Industria, construcción y servicios. Coste salarial total. Dato base.', Data: pts(3) },
    { Nombre: 'Total Nacional. Industria, construcción y servicios. Coste salarial total. Variación anual.', Data: pts(4) },
  ];
  const required = ['Industria, construcción y servicios', 'Coste salarial total', 'Dato base'];
  it('only draws a candidate containing ALL the required values', () => {
    expect(extractSeriesWithPeriods(series, MATCHERS.salarios, required).map).toEqual(new Map([[2020, 3], [2021, 4]]));
  });
  it('ignores accents and case and picks among the matching ones with the matcher', () => {
    const r = extractSeriesWithPeriods(series, MATCHERS.salarios, ['INDUSTRIA, CONSTRUCCION Y SERVICIOS', 'coste salarial TOTAL']);
    expect(r.map).toEqual(new Map([[2020, 3], [2021, 4]]));
    expect(extractSeriesWithPeriods(series, MATCHERS.salarios, ['variacion anual']).map).toEqual(new Map([[2020, 4], [2021, 5]]));
  });
  it('falls back to every candidate when none contains all the values', () => {
    expect(extractSeriesWithPeriods(series, MATCHERS.salarios, ['Nada así']).map).toEqual(new Map([[2020, 1], [2021, 2]]));
    expect(extractSeriesWithPeriods(series, MATCHERS.salarios, []).map).toEqual(new Map([[2020, 1], [2021, 2]]));
  });
});
