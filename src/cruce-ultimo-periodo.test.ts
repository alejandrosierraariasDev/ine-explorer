import { describe, expect, it } from 'vitest';
import { cruceBody, cruceRentaParo, CRUCE_RENTA_PARO_PATH, PARO, RENTA, ultimoPeriodoComun, type CruceSource } from './cruce.js';

const ind = (unidad: string, territorios: Record<string, Record<string, number>>): CruceSource['indicadores'][string] => ({
  nombre: unidad,
  unidad,
  fuente: `F${unidad}`,
  territorios: Object.fromEntries(Object.entries(territorios).map(([k, datos]) => [k, { nombre: k.toUpperCase(), datos }])),
});
const src = (a: Record<string, Record<string, number>>, b: Record<string, Record<string, number>>): CruceSource => ({ fecha_descarga: '2026-01-01', indicadores: { [RENTA]: ind('€', a), [PARO]: ind('%', b) } });

/** Datos de prueba (SUP-1): renta en 2022 y 2023, paro solo hasta 2022. */
const SUP1 = src({ x: { '2021': 9, '2022': 10000, '2023': 11000 }, y: { '2022': 20000, '2023': 21000 } }, { x: { '2021': 1, '2022': 12 }, y: { '2022': 7 } });

describe('último periodo común de renta y paro (AC-REL-1-3)', () => {
  it('renta en 2022 y 2023 y paro hasta 2022 → 2022, con los valores de 2022 de ambos', () => {
    expect(ultimoPeriodoComun(SUP1, RENTA, PARO)).toBe('2022');
    const r = cruceRentaParo(SUP1);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.periodo).toBe('2022');
    expect(r.value.territorios).toEqual([
      { codigo: 'x', nombre: 'X', valor_a: 10000, valor_b: 12 },
      { codigo: 'y', nombre: 'Y', valor_a: 20000, valor_b: 7 },
    ]);
    expect(r.value).toMatchObject({ indicador_a: { id: RENTA, unidad: '€' }, indicador_b: { id: PARO, unidad: '%' }, fuente: 'F€; F%', total_territorios: 2 });
  });
  it('prefiere el año con más territorios comunes y, entre ellos, el más reciente', () => {
    expect(ultimoPeriodoComun(src({ x: { '2022': 1, '2023': 1 }, y: { '2022': 1, '2023': 1 } }, { x: { '2022': 1, '2023': 1 }, y: { '2022': 1 } }), RENTA, PARO)).toBe('2022');
    expect(ultimoPeriodoComun(src({ x: { '2019': 1, '2024': 1, '2020': 1 } }, { x: { '2019': 1, '2024': 1, '2020': 1 } }), RENTA, PARO)).toBe('2024');
    expect(ultimoPeriodoComun(src({ x: { '2022': 1 } }, { z: { '2022': 1 } }), RENTA, PARO)).toBeUndefined();
  });
  it('en un empate, el más reciente aunque aparezca antes en los datos', () => {
    expect(ultimoPeriodoComun(src({ x: { '2024': 1 }, y: { '2020': 1 } }, { x: { '2024': 1 }, y: { '2020': 1 } }), RENTA, PARO)).toBe('2024');
  });
  it('sin año común o sin indicador → undefined, y el fichero propio da 404', () => {
    const none = src({ x: { '2023': 1 } }, { x: { '2022': 1 } });
    expect(ultimoPeriodoComun(none, RENTA, PARO)).toBeUndefined();
    expect(ultimoPeriodoComun(none, RENTA, 'nada')).toBeUndefined();
    expect(ultimoPeriodoComun(none, 'nada', PARO)).toBeUndefined();
    expect(ultimoPeriodoComun(none, 'toString', PARO)).toBeUndefined();
    expect(cruceRentaParo(none)).toEqual({ ok: false, status: 404, error: 'Sin datos de ese periodo' });
  });
  it('un periodo heredado del prototipo no cuenta', () => {
    expect(ultimoPeriodoComun(src({ x: { constructor: 1 } }, { x: {} }), RENTA, PARO)).toBeUndefined();
  });
  it('ruta del fichero propio y cuerpo con sangría de 2 espacios', () => {
    expect(CRUCE_RENTA_PARO_PATH).toBe('/data/cruce/renta-neta-media-persona/tasa-paro.json');
    const r = cruceRentaParo(SUP1);
    if (!r.ok) throw new Error(r.error);
    expect(cruceBody(r.value)).toBe(JSON.stringify(r.value, null, 2));
    expect(cruceBody(r.value)).toContain('\n  "periodo": "2022",');
  });
});
