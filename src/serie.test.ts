import { describe, expect, it } from 'vitest';
import type { IpcRecord } from './ipc-data.js';
import { contractErrors, rangeOf, SERIE_FIELDS, serieOf } from './serie.js';

const rec = (periodo: string, valor: number): IpcRecord => ({ indicador: 'IPC general. Variación anual', territorio: 'España', periodo, valor, unidad: '%', fuente: 'INE', fecha_descarga: '2026-12-19' });
const RECORDS = [rec('2026-08', 2.1), rec('2026-09', 3), rec('2026-10', 3.1)];

describe('serieOf', () => {
  it('devuelve todos los periodos y valores en orden, con la cabecera del primer registro', () => {
    expect(serieOf(RECORDS)).toEqual({
      indicador: 'IPC general. Variación anual',
      territorio: 'España',
      unidad: '%',
      fuente: 'INE',
      fecha_descarga: '2026-12-19',
      desde: '2026-08',
      hasta: '2026-10',
      datos: [
        { periodo: '2026-08', valor: 2.1 },
        { periodo: '2026-09', valor: 3 },
        { periodo: '2026-10', valor: 3.1 },
      ],
    });
  });
  it('limita al rango, con límites incluidos', () => {
    const s = serieOf(RECORDS, '2026-09', '2026-09');
    expect(s.datos).toEqual([{ periodo: '2026-09', valor: 3 }]);
    expect([s.desde, s.hasta]).toEqual(['2026-09', '2026-09']);
    expect(serieOf(RECORDS, '2026-09').datos).toHaveLength(2);
    expect(serieOf(RECORDS, undefined, '2026-09').datos).toHaveLength(2);
  });
  it('con rango vacío o sin registros mantiene la forma', () => {
    const empty = serieOf(RECORDS, '2030-01');
    expect(empty.datos).toEqual([]);
    expect([empty.desde, empty.hasta, empty.territorio]).toEqual(['', '', 'España']);
    expect(serieOf([])).toMatchObject({ indicador: '', territorio: '', unidad: '', fuente: '', fecha_descarga: '', datos: [] });
  });
});

describe('rangeOf', () => {
  it('lee desde y hasta solo si son periodos AAAA-MM', () => {
    expect(rangeOf('desde=2026-01&hasta=2026-10')).toEqual({ desde: '2026-01', hasta: '2026-10' });
    expect(rangeOf('desde=2026-13&hasta=x')).toEqual({});
    expect(rangeOf('hasta=2026-02')).toEqual({ hasta: '2026-02' });
    expect(rangeOf('')).toEqual({});
    expect(rangeOf(undefined)).toEqual({});
  });
  it('no añade claves para los límites que faltan y exige el periodo completo', () => {
    expect(rangeOf('hasta=2026-02')).toStrictEqual({ hasta: '2026-02' });
    expect(rangeOf('desde=2026-02')).toStrictEqual({ desde: '2026-02' });
    expect(Object.keys(rangeOf(''))).toEqual([]);
    expect(rangeOf('desde=x2026-01&hasta=2026-011')).toStrictEqual({});
  });
});

describe('contrato de serie', () => {
  const real = (): Record<string, unknown> => JSON.parse(JSON.stringify(serieOf(RECORDS))) as Record<string, unknown>;
  it('la respuesta real cumple el contrato', () => {
    expect(contractErrors(real())).toEqual([]);
  });
  it.each(SERIE_FIELDS.map((f) => f.nombre))('falla si falta %s', (nombre) => {
    const r = real();
    const [top, sub] = nombre.split('[].');
    if (sub === undefined) delete r[top as string];
    else delete (r.datos as Array<Record<string, unknown>>)[1]?.[sub];
    expect(contractErrors(r).length).toBeGreaterThan(0);
  });
  it('falla si un valor numérico pasa a texto', () => {
    const r = real();
    ((r.datos as Array<Record<string, unknown>>)[0] as Record<string, unknown>).valor = '1.7';
    expect(contractErrors(r)).toEqual(['datos[].valor: se esperaba number y llegó string']);
  });
  it('falla si un campo de texto cambia de tipo, es nulo o la raíz no es un objeto', () => {
    const r = real();
    r.territorio = 4;
    r.datos = null;
    expect(contractErrors(r)).toEqual([
      'territorio: se esperaba string y llegó number',
      'datos: se esperaba array y llegó null',
      'datos[].periodo: se esperaba string y llegó nada',
      'datos[].valor: se esperaba number y llegó nada',
    ]);
    expect(contractErrors(null)).toHaveLength(SERIE_FIELDS.length);
    expect(contractErrors('x')).toHaveLength(SERIE_FIELDS.length);
  });
});
