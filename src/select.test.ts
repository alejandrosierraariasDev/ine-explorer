import { describe, expect, it } from 'vitest';
import { bestId, MATCHERS, normalize, score } from './select.js';

const OPS = [
  { Id: 25, Codigo: 'IPC', Nombre: 'Índice de Precios de Consumo (IPC)' },
  { Id: 28, Codigo: 'EAES', Nombre: 'Encuesta Anual de Estructura Salarial' },
];

describe('normalize', () => {
  it('lowercases and strips accents', () => {
    expect(normalize('Índice ÁÑO')).toBe('indice ano');
  });
  it('strips the whole combining range, from U+0300 to U+036F', () => {
    expect(normalize('a\u0300e\u036f')).toBe('ae');
    expect(normalize('a\u02ffe\u0370')).toBe('a\u02ffe\u0371');
  });
});

describe('MATCHERS', () => {
  const s = (text: string, k: 'ipc' | 'salarios') => score({ n: text }, MATCHERS[k]);
  it('salarios wants its own words and avoids IPC and regions', () => {
    expect(s('Ganancia media anual por trabajador. Total nacional. Ambos sexos', 'salarios')).toBe(6);
    expect(s('Estructura salarial EAES', 'salarios')).toBe(2);
    expect(s('IPC de consumo', 'salarios')).toBe(-4);
    expect(s('Madrid, mujeres, provincia', 'salarios')).toBe(-6);
    expect(s('Andalucía', 'salarios')).toBe(-2);
  });
  it('ipc wants its own words and avoids salarios and groups', () => {
    expect(s('IPC consumo. Índice general nacional. Media anual', 'ipc')).toBe(6);
    expect(s('Ganancia salarial por trabajador EAES', 'ipc')).toBe(-8);
    expect(s('Grupo alimentos', 'ipc')).toBe(-4);
    expect(s('ocio', 'ipc')).toBe(-2);
    expect(s('tasa', 'ipc')).toBe(-2);
  });
});

describe('score', () => {
  it('adds wanted matches and subtracts twice the avoided ones', () => {
    const m = { want: [/a/, /b/], avoid: [/c/] };
    expect(score({ x: 'a b' }, m)).toBe(2);
    expect(score({ x: 'a', y: 'c' }, m)).toBe(-1);
    expect(score({ x: 1, y: { z: 'a' } }, m)).toBe(0);
    expect(score({ x: 'A' }, m)).toBe(1);
    expect(score({ n: 5 }, { want: [/5/], avoid: [] })).toBe(1);
    expect(score({ a: 'ip', b: 'c' }, { want: [/ipc/], avoid: [] })).toBe(0);
  });
});

describe('bestId', () => {
  it('picks the operation of each series', () => {
    expect(bestId(OPS, MATCHERS.ipc)).toBe('25');
    expect(bestId(OPS, MATCHERS.salarios)).toBe('28');
    expect(bestId([...OPS].reverse(), MATCHERS.ipc)).toBe('25');
    expect(bestId({ items: OPS }, MATCHERS.salarios)).toBe('28');
  });
  it('keeps the first on ties and skips items without id', () => {
    expect(bestId([{ Id: 1 }, { Id: 2 }], MATCHERS.ipc)).toBe('1');
    expect(bestId([null, 3, { Nombre: 'IPC' }, { Id: 4 }], MATCHERS.ipc)).toBe('4');
    expect(bestId([{ Id: 1, Nombre: 'x' }, { Id: 2, Nombre: 'general' }], MATCHERS.ipc)).toBe('2');
    expect(bestId([], MATCHERS.ipc)).toBeUndefined();
  });
  it('prefers specific values for each series', () => {
    const vals = [{ Id: 1, Nombre: 'Alimentos' }, { Id: 2, Nombre: 'Índice general' }];
    expect(bestId(vals, MATCHERS.ipc)).toBe('2');
    const sal = [{ Id: 1, Nombre: 'Mujeres' }, { Id: 2, Nombre: 'Ambos sexos' }];
    expect(bestId(sal, MATCHERS.salarios)).toBe('2');
  });
});

describe('matcher discrimination', () => {
  const sc = (n: string, k: 'ipc' | 'salarios') => score({ Nombre: n }, MATCHERS[k]);
  it.each(['Grupo', 'Subgrupo', 'Rubrica'])('ipc avoids %s', (w) => {
    expect(sc(`${w} alimentos. Índice. Nacional`, 'ipc')).toBeLessThan(sc('Índice general. Nacional. Media anual', 'ipc'));
  });
  it.each(['Comunidad de Madrid', 'CCAA Madrid', 'Provincia Madrid'])('salarios avoid %s', (w) => {
    expect(sc(`${w}. Ganancia media anual`, 'salarios')).toBeLessThan(sc('Total Nacional. Ganancia media anual', 'salarios'));
  });
  const ipcBad = [
    'alimentos', 'bebidas', 'vestido', 'calzado', 'vivienda', 'menaje', 'sanidad', 'transporte', 'comunicaciones',
    'ocio', 'cultura', 'ensenanza', 'hoteles', 'restaurantes', 'subyacente', 'energetica', 'especial', 'variacion', 'tasa',
  ];
  it.each(ipcBad)('ipc avoids %s', (w) => {
    expect(sc(`${w} nacional`, 'ipc')).toBeLessThan(sc('nacional', 'ipc'));
  });
  const salBad = [
    'andalucia', 'aragon', 'asturias', 'balears', 'canarias', 'cantabria', 'castilla', 'cataluna', 'comunitat',
    'valenciana', 'extremadura', 'galicia', 'madrid', 'murcia', 'navarra', 'pais vasco', 'rioja', 'ceuta', 'melilla',
    'mujeres', 'hombres', 'sector', 'ocupacion', 'actividad',
  ];
  it.each(salBad)('salarios avoid %s', (w) => {
    expect(sc(`${w} nacional`, 'salarios')).toBeLessThan(sc('nacional', 'salarios'));
  });
});
