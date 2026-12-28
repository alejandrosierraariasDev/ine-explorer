import { describe, expect, it } from 'vitest';
import { cruceOf, ficherosPar, parRespuesta, periodosPar, periodosRentaParo, PARO, RENTA, type CruceSource } from './cruce.js';

const FUENTE: CruceSource = {
  fecha_descarga: '2026-12-01',
  indicadores: {
    x: { nombre: 'X', unidad: 'u', fuente: 'f', territorios: { espana: { nombre: 'España', datos: { '2023': 1, '2024': 2, '2025': 3 } }, rioja: { nombre: 'Rioja', datos: { '2024': 9, '2025': 4 } } } },
    y: { nombre: 'Y', unidad: 'v', fuente: 'g', territorios: { espana: { nombre: 'España', datos: { '2024': 5, '2025': 6 } }, rioja: { nombre: 'Rioja', datos: { '2024': 7, '2025': 8 } } } },
    [RENTA]: { nombre: 'R', unidad: 'e', fuente: 'h', territorios: { espana: { nombre: 'España', datos: { '2022': 15000 } } } },
    [PARO]: { nombre: 'P', unidad: '%', fuente: 'h', territorios: { espana: { nombre: 'España', datos: { '2022': 12.5 } } } },
  },
};
const q = (a: string, b: string, periodo: string): string => new URLSearchParams({ indicador_a: a, indicador_b: b, periodo }).toString();
const valor = (r: ReturnType<typeof cruceOf>): unknown => (r.ok ? r.value : undefined);

describe('lista de periodos de un par con la respuesta de «cruce» de cada uno (una sola petición)', () => {
  it('trae los periodos en común y, por cada uno, la misma respuesta que la consulta «cruce»', () => {
    const r = periodosPar(FUENTE, 'y', 'x');
    expect(r).toEqual({ ok: true, value: { periodos: ['2024', '2025'], cruces: { '2024': valor(cruceOf(FUENTE, q('y', 'x', '2024'))), '2025': valor(cruceOf(FUENTE, q('y', 'x', '2025'))) } } });
  });
  it('el último periodo trae todos sus territorios en común, con valor_a del primero', () => {
    const r = periodosPar(FUENTE, 'x', 'y');
    expect(r.ok && r.value.cruces['2025']?.territorios).toEqual([
      { codigo: 'espana', nombre: 'España', valor_a: 3, valor_b: 6 },
      { codigo: 'rioja', nombre: 'Rioja', valor_a: 4, valor_b: 8 },
    ]);
  });
  it('sin periodos en común, 404', () => {
    expect(periodosPar(FUENTE, 'x', RENTA)).toEqual({ ok: false, status: 404, error: 'Sin datos de ese periodo' });
  });
  it('el fichero de periodos del par, el de renta y paro y el publicado son esa misma lista', () => {
    expect(parRespuesta(FUENTE, { a: 'y', b: 'x', fichero: 'periodos' })).toEqual(periodosPar(FUENTE, 'y', 'x'));
    expect(periodosRentaParo(FUENTE)).toEqual(periodosPar(FUENTE, RENTA, PARO));
    const lista = periodosPar(FUENTE, 'y', 'x');
    expect(ficherosPar(FUENTE, 'y', 'x')[0]).toEqual(['/data/cruce/y/x/periodos.json', lista.ok ? lista.value : undefined]);
  });
});
