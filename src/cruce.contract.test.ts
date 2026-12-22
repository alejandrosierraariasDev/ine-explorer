import { describe, expect, it } from 'vitest';
import { CRUCE_FIELDS } from './cruce.js';
import { CRUCE_EJEMPLO } from './cruce-snapshot.js';
import { contractErrors } from './serie.js';

const copy = (): Record<string, unknown> => JSON.parse(JSON.stringify(CRUCE_EJEMPLO)) as Record<string, unknown>;

describe('contrato de «cruce»', () => {
  it('la respuesta real cumple', () => {
    expect(contractErrors(CRUCE_EJEMPLO, CRUCE_FIELDS)).toEqual([]);
  });
  it('falla si falta cualquier campo de primer nivel', () => {
    for (const f of CRUCE_FIELDS.filter((x) => !/[.[]/.test(x.nombre))) {
      const c = copy();
      delete c[f.nombre];
      expect(contractErrors(c, CRUCE_FIELDS), f.nombre).not.toEqual([]);
    }
  });
  it('falla si falta un campo anidado o de territorio', () => {
    const c = copy();
    delete (c['indicador_a'] as Record<string, unknown>)['id'];
    expect(contractErrors(c, CRUCE_FIELDS)).not.toEqual([]);
    const d = copy();
    delete ((d['territorios'] as Array<Record<string, unknown>>)[0] as Record<string, unknown>)['valor_b'];
    expect(contractErrors(d, CRUCE_FIELDS)).not.toEqual([]);
  });
  it('falla si un valor numérico pasa a texto', () => {
    const c = copy();
    ((c['territorios'] as Array<Record<string, unknown>>)[0] as Record<string, unknown>)['valor_a'] = '100';
    expect(contractErrors(c, CRUCE_FIELDS)).not.toEqual([]);
    const d = copy();
    d['total_territorios'] = '1';
    expect(contractErrors(d, CRUCE_FIELDS)).not.toEqual([]);
  });
});
