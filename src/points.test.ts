import { describe, expect, it } from 'vitest';
import { extractYearMap, idOf, listOf, toNumber } from './points.js';

const firstId = (d: unknown): string | undefined => {
  const f = listOf(d)[0];
  return typeof f === 'object' && f !== null ? idOf(f as Record<string, unknown>) : undefined;
};

describe('toNumber', () => {
  it('parses numbers and decimal commas', () => {
    expect(toNumber(5)).toBe(5);
    expect(toNumber('105,5')).toBe(105.5);
    expect(toNumber(' 3 ')).toBe(3);
  });
  it('rejects invalid', () => {
    expect(toNumber('')).toBeUndefined();
    expect(toNumber('x')).toBeUndefined();
    expect(toNumber(NaN)).toBeUndefined();
    expect(toNumber(null)).toBeUndefined();
  });
});

describe('extractYearMap', () => {
  it('reads direct points', () => {
    expect(extractYearMap([{ Anyo: 2020, Valor: '1,5' }, { year: 2021, value: 2 }])).toEqual(
      new Map([[2020, 1.5], [2021, 2]]),
    );
  });
  it('reads nested INE series and averages months', () => {
    const data = [{ Nombre: 'a', Data: [{ Anyo: 2020, Valor: 1 }, { Anyo: 2020, Valor: 3 }] }];
    expect(extractYearMap(data)).toEqual(new Map([[2020, 2]]));
  });
  it('reads objects, skips empty branches and non-points', () => {
    expect(extractYearMap({ a: 'x', b: [1, null, [], [{ Anyo: 2020, Valor: 4 }]] })).toEqual(new Map([[2020, 4]]));
    expect(extractYearMap({ a: [{ Anyo: 'x', Valor: 1 }], b: [{ Anyo: 2020, Valor: 'x' }] })).toEqual(new Map());
    expect(extractYearMap('texto')).toEqual(new Map());
    expect(extractYearMap([{ periodo: 2019.0, valor: 1 }, null])).toEqual(new Map([[2019, 1]]));
  });
});

describe('firstId', () => {
  it('finds ids', () => {
    expect(firstId([{ Id: 3 }])).toBe('3');
    expect(firstId({ items: [{ codigo: 'A' }] })).toBe('A');
  });
  it('returns undefined otherwise', () => {
    expect(firstId([])).toBeUndefined();
    expect(firstId([1])).toBeUndefined();
    expect(firstId([null])).toBeUndefined();
    expect(firstId([{ Id: {} }])).toBeUndefined();
    expect(firstId('x')).toBeUndefined();
    expect(firstId({ a: 1 })).toBeUndefined();
    expect(firstId(null)).toBeUndefined();
    expect(listOf({ a: 1 })).toEqual([]);
    expect(listOf(7)).toEqual([]);
  });
});

describe('keys', () => {
  it.each(['Anyo', 'anyo', 'year', 'Year', 'Año', 'año', 'periodo', 'Periodo'])('year key %s', (k) => {
    expect(extractYearMap([{ [k]: 2020, Valor: 1 }])).toEqual(new Map([[2020, 1]]));
  });
  it.each(['Valor', 'valor', 'value', 'Value'])('value key %s', (k) => {
    expect(extractYearMap([{ Anyo: 2020, [k]: 1 }])).toEqual(new Map([[2020, 1]]));
  });
  it('rejects blank strings', () => {
    expect(toNumber('   ')).toBeUndefined();
  });
  it.each(['Id', 'id', 'Codigo', 'codigo', 'Cod', 'cod'])('id key %s', (k) => {
    expect(firstId([{ [k]: 9 }])).toBe('9');
  });
  it('finds id inside object lists and prefers first non-matching keys', () => {
    expect(firstId({ n: 1, items: [{ Id: 'a' }, { Id: 'b' }] })).toBe('a');
    expect(firstId({ items: [{ Id: 'a' }] })).toBe('a');
  });
});
