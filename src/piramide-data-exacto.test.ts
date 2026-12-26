import { describe, expect, it } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { poblacionFixtures, TABLA_QUINQUENAL } from '../tests/fake-poblacion.js';
import { choose, fetchPiramide, tvOf } from './piramide-data.js';
import { connect } from './session.js';
import type { GroupsResp, Value, ValuesResp } from './steps.js';

const value = (Id: number, Nombre: string): Value => ({ Id, Nombre, FK_Variable: 9 });

describe('choose: nombres exactos', () => {
  it('sexo: solo «hombres» y «mujeres» enteros, aunque traigan espacios alrededor', () => {
    const vs = [value(1, ' Hombres '), value(2, 'Hombres jóvenes'), value(3, 'No hombres'), value(4, ' Mujeres '), value(5, 'Mujeres mayores'), value(6, 'Otras mujeres')];
    expect(choose('Sexo', vs).map((v) => v.Id)).toEqual([1, 4]);
  });
  it('resto: el total es el que empieza por total, nacional o España (tras quitar espacios)', () => {
    expect(choose('Territorio', [value(1, 'Subtotal Madrid'), value(2, ' Total')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Territorio', [value(1, 'Madrid'), value(2, ' Nacional')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Territorio', [value(1, 'Toda España'), value(2, 'España')]).map((v) => v.Id)).toEqual([2]);
  });
});

describe('tvOf: solo la tabla pedida', () => {
  const groups: GroupsResp = {
    results_by_table: [
      { table_id: '9', selected_variables: [{ Id: 1, Nombre: 'Edad' }, { Id: 2, Nombre: 'Sexo' }] },
      { table_id: '5', selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Edad' }, { Id: 3, Nombre: 'Otro' }] },
    ],
  };
  const values = (sexo: Value[], otro: Value[] = []): ValuesResp => ({
    results: [
      { table_id: '9', group_id: '1', selected_values: [value(99, 'Hombres')] },
      { table_id: '5', group_id: '1', selected_values: sexo },
      { table_id: '5', group_id: '2', selected_values: [value(3, '0-4 años')] },
      { table_id: '5', group_id: '3', selected_values: otro },
    ],
  });
  it('usa las variables y los valores de su tabla, con hombres y mujeres aunque lleven espacios', () => {
    expect(tvOf(groups, values([value(1, ' Hombres '), value(2, ' Mujeres ')]), '5')).toEqual(['9:1', '9:2', '9:3']);
  });
  it('un valor que solo contiene «hombres» o «mujeres» no cuenta como ese sexo', () => {
    const muj = [value(2, 'Mujeres')];
    const hom = [value(1, 'Hombres')];
    expect(() => tvOf(groups, values(muj, [value(7, 'Hombres extra')]), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(muj, [value(7, 'Extra hombres')]), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(hom, [value(7, 'Mujeres extra')]), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(hom, [value(7, 'Extra mujeres')]), '5')).toThrow('sexo y grupos');
  });
});

describe('fetchPiramide: operación y etiqueta', () => {
  it('toma las tablas de la operación elegida aunque la respuesta traiga antes otra', async () => {
    const fx = (): ReturnType<typeof poblacionFixtures> => {
      const f = poblacionFixtures();
      f[1].results_by_operation = [{ operation_id: '99', tables: [{ ...TABLA_QUINQUENAL, Id: 777 }] }, ...f[1].results_by_operation];
      return f;
    };
    const fake = fakeMcp(fx);
    const p = await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }));
    expect(p.fuente_url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
  });
  it('registra cada llamada con la etiqueta «poblacion»', async () => {
    const fake = fakeMcp(poblacionFixtures);
    const log: string[] = [];
    await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher, log: (tool, serie) => log.push(`${tool}:${serie}`) }));
    expect(log).toEqual([
      'ine_select_operation:poblacion',
      'ine_select_multiple_tables:poblacion',
      'ine_select_multiple_table_groups:poblacion',
      'ine_select_multiple_values:poblacion',
      'ine_select_multiple_table_data:poblacion',
    ]);
  });
  it('pide la operación de población y, en el paso 4, todos los valores de cada variable de la tabla', async () => {
    const fake = fakeMcp(poblacionFixtures);
    await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }));
    expect(fake.args[0]).toEqual({ queries: ['población', 'estadística continua de población', 'cifras de población', 'padrón'] });
    const vars = poblacionFixtures()[2].results_by_table[0]?.selected_variables ?? [];
    expect(vars.length).toBeGreaterThan(1);
    expect(fake.args[3]).toEqual({ det: 0, requests: vars.map((v) => ({ table_id: '56934', group_id: String(v.Id), top_n: 300 })) });
  });
});
