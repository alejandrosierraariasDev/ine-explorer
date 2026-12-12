import { describe, expect, it } from 'vitest';
import { extractSeries } from './pick.js';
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
  it('averages repeated years', () => {
    const data = [{ Anyo: 2020, Valor: 2 }, { Anyo: 2020, Valor: 4 }];
    expect(extractSeries(data, MATCHERS.ipc)).toEqual(new Map([[2020, 3]]));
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
