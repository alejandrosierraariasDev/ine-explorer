import { describe, expect, it } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { ETIQUETAS_PRUEBA, poblacionFixtures, valorPrueba } from '../tests/fake-poblacion.js';
import { choose, downloadPiramide, entradaDe, extra, fetchPiramide, fuenteDe, peticionesDe, pickOperation, pickTable, tvOf, type DataResp } from './piramide-data.js';
import { connect } from './session.js';
import type { GroupsResp, Table, Value, ValuesResp } from './steps.js';

const table = (Id: number, Nombre: string): Table => ({ Id, Nombre, FK_Periodicidad: 6 });
const value = (Id: number, Nombre: string): Value => ({ Id, Nombre, FK_Variable: 9 });

describe('pickOperation', () => {
  it('prefiere la continua de población y si no cualquiera de población o padrón', () => {
    expect(pickOperation([{ Id: 1, Nombre: 'Padrón' }, { Id: 2, Nombre: 'Estadística Continua de Población' }])?.Id).toBe(2);
    expect(pickOperation([{ Id: 1, Nombre: 'IPC' }, { Id: 3, Nombre: 'Otra población' }])?.Id).toBe(3);
    expect(pickOperation([{ Id: 1, Nombre: 'IPC' }])).toBeUndefined();
  });
});

describe('pickTable', () => {
  it('elige la nacional por sexo y grupos quinquenales', () => {
    const t = [table(1, 'Población por comunidad autónoma, sexo y edad (grupos quinquenales)'), table(2, 'Población por sexo y edad (grupos quinquenales)'), table(3, 'Población por sexo y edad')];
    expect(pickTable(t)?.Id).toBe(2);
    expect(pickTable(t.slice(0, 1))?.Id).toBe(1);
    expect(pickTable(t.slice(2))).toBeUndefined();
  });
});

describe('choose', () => {
  it('sexo: solo hombres y mujeres; edad: solo grupos; resto: un total', () => {
    expect(choose('Sexo', [value(1, 'Hombres'), value(2, 'Total'), value(3, 'Mujeres')]).map((v) => v.Id)).toEqual([1, 3]);
    expect(choose('Edad', [value(1, 'Todas las edades'), value(2, '0-4 años')]).map((v) => v.Id)).toEqual([2]);
    const edades = [value(1, 'Todas las edades'), ...Array.from({ length: 21 }, (_, i) => value(10 + i, i === 20 ? '100 y más años' : `De ${i * 5} a ${i * 5 + 4} años`)), value(40, 'De 0 a 9 años')];
    expect(choose('Edad (grupos quinquenales)', edades).map((v) => v.Id)).toEqual(Array.from({ length: 21 }, (_, i) => 10 + i));
    expect(choose('Territorio', [value(1, 'Madrid'), value(2, 'Total Nacional')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Territorio', [value(1, 'Variación'), value(2, 'Madrid')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Territorio', [value(1, 'Variación')])).toEqual([]);
  });
});

describe('tvOf', () => {
  const groups: GroupsResp = { results_by_table: [{ table_id: '5', selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Edad' }] }] };
  const values = (sexo: Value[], edad: Value[]): ValuesResp => ({ results: [{ table_id: '5', group_id: '1', selected_values: sexo }, { table_id: '5', group_id: '2', selected_values: edad }, { table_id: '9', group_id: '2', selected_values: [] }] });
  const hm = [value(1, 'Hombres'), value(2, 'Mujeres')];
  it('construye FK:Id con los objetos del paso 4', () => {
    expect(tvOf(groups, values(hm, [value(3, '0-4 años')]), '5')).toEqual(['9:1', '9:2', '9:3']);
  });
  it('lanza si falta hombres, mujeres o los grupos', () => {
    expect(() => tvOf(groups, values(hm.slice(1), [value(3, '0-4 años')]), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(hm.slice(0, 1), [value(3, '0-4 años')]), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(hm, []), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(hm, []), '7')).toThrow('sexo y grupos');
  });
});

describe('descarga completa contra el doble del MCP', () => {
  it('hace los 5 pasos en una sesión y devuelve primer y último año', async () => {
    const fake = fakeMcp(poblacionFixtures);
    const p = await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }), new Date('2026-12-25T10:00:00Z'));
    expect(p.anios).toEqual([2021, 2024]);
    expect(p.grupos).toHaveLength(21);
    expect(p.grupos[0]).toEqual({ grupo: '0-4', hombres: [valorPrueba(0, 0, 2021) + 1, valorPrueba(0, 0, 2024) + 1], mujeres: [valorPrueba(1, 0, 2021) + 1, valorPrueba(1, 0, 2024) + 1] });
    expect(p.grupos[20]?.grupo).toBe('100+');
    expect(p.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_PRUEBA);
    expect(p.fuente_url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
    expect(p.fecha_descarga).toBe('2026-12-25');
    expect(extra()).toEqual({ top_n: 300 });
  });
  it('downloadPiramide abre la sesión', async () => {
    const fake = fakeMcp(poblacionFixtures);
    expect((await downloadPiramide({ url: 'u', fetcher: fake.fetcher })).grupos).toHaveLength(21);
  });
});

describe('piezas de la descarga', () => {
  const groups: GroupsResp = { results_by_table: [{ table_id: '5', selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Edad' }] }] };
  it('peticionesDe pide todos los grupos de la tabla con todos sus valores', () => {
    expect(peticionesDe(groups, '5')).toEqual([
      { table_id: '5', group_id: '1', top_n: 300 },
      { table_id: '5', group_id: '2', top_n: 300 },
    ]);
    expect(peticionesDe(groups, '7')).toEqual([]);
  });
  it('entradaDe toma la de la tabla, o la primera, y lanza si no hay ninguna', () => {
    const a = { table_id: '9', results: [] };
    const b = { table_id: '5', results: [] };
    expect(entradaDe({ results: [a, b] }, '5')).toBe(b);
    expect(entradaDe({ results: [a] }, '5')).toBe(a);
    expect(() => entradaDe({ results: [] }, '5')).toThrow('incompleta');
  });
  it('fuenteDe conserva la URL del INE y si no usa la de la tabla', () => {
    const t = table(56934, 'Población');
    const con = (url?: string): DataResp['results'][number] => ({ source: { table: { url } }, results: [] });
    expect(fuenteDe(t, con('https://www.ine.es/x'))).toEqual({ nombre: 'INE – Población', url: 'https://www.ine.es/x' });
    expect(fuenteDe(t, con(['http', '//www.ine.es/x'].join(':'))).url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
    expect(fuenteDe(t, con('https://otro.es/www.ine.es/')).url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
    expect(fuenteDe(t, con()).url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
    expect(fuenteDe(t, { results: [] }).url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
  });
  it('lanza si la respuesta de tablas no trae la operación elegida', async () => {
    const sinOperacion = (): ReturnType<typeof poblacionFixtures> => {
      const f = poblacionFixtures() as unknown as unknown[];
      f[1] = { results_by_operation: [{ operation_id: '99', tables: [] }] };
      return f as unknown as ReturnType<typeof poblacionFixtures>;
    };
    const fake = fakeMcp(sinOperacion);
    await expect(fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }))).rejects.toThrow('incompleta');
  });
});
