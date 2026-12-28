import { describe, expect, it } from 'vitest';
import { ficherosPar, ficherosPares, type CruceSource } from './cruce.js';

const FUENTE: CruceSource = {
  fecha_descarga: '2026-12-01',
  indicadores: {
    x: { nombre: 'X', unidad: 'u', fuente: 'f', territorios: { espana: { nombre: 'España', datos: { '2023': 1, '2024': 2 } } } },
    y: { nombre: 'Y', unidad: 'v', fuente: 'f', territorios: { espana: { nombre: 'España', datos: { '2024': 5, '2025': 6 } } } },
    z: { nombre: 'Z', unidad: 'w', fuente: 'f', territorios: { espana: { nombre: 'España', datos: { '2019': 9 } } } },
  },
};

describe('ficheros propios de los pares', () => {
  it('un par: sus periodos y la respuesta de cada uno, con valor_a del primero', () => {
    const f = ficherosPar(FUENTE, 'y', 'x');
    expect(f.map(([ruta]) => ruta)).toEqual(['/data/cruce/y/x/periodos.json', '/data/cruce/y/x/2024.json']);
    expect(f[0]?.[1]).toMatchObject({ periodos: ['2024'] });
    expect(f[1]?.[1]).toMatchObject({ periodo: '2024', territorios: [{ codigo: 'espana', nombre: 'España', valor_a: 5, valor_b: 2 }] });
  });
  it('sin periodos en común o con un indicador desconocido, ninguno', () => {
    expect(ficherosPar(FUENTE, 'x', 'z')).toEqual([]);
    expect(ficherosPar(FUENTE, 'x', 'nada')).toEqual([]);
  });
  it('todos los pares en los dos órdenes, sin el mismo indicador dos veces', () => {
    expect(ficherosPares(FUENTE, ['x', 'y', 'z']).map(([ruta]) => ruta)).toEqual([
      '/data/cruce/x/y/periodos.json',
      '/data/cruce/x/y/2024.json',
      '/data/cruce/y/x/periodos.json',
      '/data/cruce/y/x/2024.json',
    ]);
    expect(ficherosPares(FUENTE, ['x', 'x'])).toEqual([]);
  });
});
