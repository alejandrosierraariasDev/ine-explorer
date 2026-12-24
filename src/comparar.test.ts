import { describe, expect, it } from 'vitest';
import { COMPARAR_FIELDS, compararOf, PARO_CONTRATO_PATH, PARO_CONTRATO_URL, PARO_PATH, PARO_URL } from './comparar.js';
import type { IpcRecord } from './ipc-data.js';
import { contractErrors } from './serie.js';

const rec = (m: number, territorio = 'España'): IpcRecord => ({ indicador: 'IPC general. Variación anual', territorio, periodo: `2026-0${m}`, valor: m / 10, unidad: '%', fuente: 'INE', fecha_descarga: '2026-12-19' });
const RECORDS = [rec(1), rec(2), rec(3)];

describe('comparar territorios', () => {
  it('la respuesta cumple el contrato y trae los datos de España', () => {
    const r = compararOf(RECORDS);
    expect(contractErrors(r, COMPARAR_FIELDS)).toEqual([]);
    expect(r).toMatchObject({ indicador: 'ipc-general', nombre: 'IPC general. Variación anual', unidad: '%', fuente: 'INE', fecha_descarga: '2026-12-19', total_territorios: 1 });
    expect(r.territorios).toEqual([{ codigo: 'espana', nombre: 'España', datos: RECORDS.map((x) => ({ periodo: x.periodo, valor: x.valor })) }]);
  });
  it('solo toma los registros del territorio pedido', () => {
    expect(compararOf([rec(1), rec(2, 'Otra')]).territorios[0]?.datos).toHaveLength(1);
  });
  it('sin datos devuelve la forma con textos vacíos', () => {
    const r = compararOf([]);
    expect(r).toMatchObject({ nombre: '', unidad: '', fuente: '', fecha_descarga: '' });
    expect(r.territorios[0]?.datos).toEqual([]);
    expect(contractErrors(r, COMPARAR_FIELDS)).toEqual([]);
  });
  it('falla si falta un campo documentado', () => {
    for (const f of COMPARAR_FIELDS) {
      const r = JSON.parse(JSON.stringify(compararOf(RECORDS))) as Record<string, unknown>;
      const parts = f.nombre.split('.');
      let node: unknown = r;
      for (const p of parts.slice(0, -1)) {
        const key = p.replace('[]', '');
        const v = (node as Record<string, unknown>)[key];
        node = Array.isArray(v) ? v[0] : v;
      }
      delete (node as Record<string, unknown>)[parts.at(-1)?.replace('[]', '') ?? ''];
      expect(contractErrors(r, COMPARAR_FIELDS), f.nombre).not.toEqual([]);
    }
  });
  it('falla si un campo cambia de tipo', () => {
    const r = compararOf(RECORDS);
    const bad = { ...r, territorios: [{ ...r.territorios[0], datos: [{ periodo: '2026-01', valor: '0.1' }] }] };
    expect(contractErrors(bad, COMPARAR_FIELDS)).not.toEqual([]);
  });
  it('documenta un campo numérico en el primer nivel, que cuenta los territorios pedidos', () => {
    expect(COMPARAR_FIELDS.filter((f) => f.tipo === 'number' && !f.nombre.includes('.')).map((f) => f.nombre)).toEqual(['total_territorios']);
    expect(compararOf(RECORDS, ['espana', 'espana']).total_territorios).toBe(2);
    expect(compararOf(RECORDS, []).total_territorios).toBe(0);
  });
  it('cada campo documentado tiene descripción', () => {
    for (const f of COMPARAR_FIELDS) expect(f.descripcion.length, f.nombre).toBeGreaterThan(10);
  });
  it('un territorio que el producto no tiene sale sin nombre ni datos', () => {
    expect(compararOf(RECORDS, ['marte']).territorios).toEqual([{ codigo: 'marte', nombre: '', datos: [] }]);
  });
  it('falla si el total de territorios pasa a texto', () => {
    expect(contractErrors({ ...compararOf(RECORDS), total_territorios: '1' }, COMPARAR_FIELDS)).toEqual(['total_territorios: se esperaba number y llegó string']);
  });
});

describe('direcciones publicadas de la tasa de paro por comunidad', () => {
  it('la propia de «Relaciones» y la del contrato, absolutas y relativas a la página', () => {
    expect([PARO_PATH, PARO_URL, PARO_CONTRATO_PATH, PARO_CONTRATO_URL]).toEqual(['/comparar/paro-ccaa.json', 'comparar/paro-ccaa.json', '/data/comparar/paro-ccaa.json', 'data/comparar/paro-ccaa.json']);
  });
  it('la ruta relativa es la de «comparar territorios»', () => {
    expect(PARO_URL).toBe('comparar/paro-ccaa.json');
    expect(PARO_PATH).toBe('/comparar/paro-ccaa.json');
    expect(PARO_CONTRATO_URL).toBe('data/comparar/paro-ccaa.json');
  });
});
