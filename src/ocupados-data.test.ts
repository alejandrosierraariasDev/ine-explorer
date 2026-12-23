import { describe, expect, it } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { epaFixtures } from '../tests/fake-epa.js';
import { choose, downloadOcupados, fetchOcupados, pickOperation, pickTable, tvOf, urlOf } from './ocupados-data.js';
import { connect } from './session.js';
import type { GroupsResp, Table, Value, ValuesResp } from './steps.js';

const table = (Id: number, Nombre: string, FK_Periodicidad = 3): Table => ({ Id, Nombre, FK_Periodicidad });
const value = (Id: number, Nombre: string): Value => ({ Id, Nombre, FK_Variable: 9 });

describe('pickOperation', () => {
  it('prefiere el id 30, luego el código EPA y por último el nombre', () => {
    const ops = [
      { Id: 5, Nombre: 'Encuesta de Población Activa (EPA)', Codigo: 'X' },
      { Id: 6, Nombre: 'Otra', Codigo: 'EPA' },
      { Id: 30, Nombre: 'Otra más' },
    ];
    expect(pickOperation(ops)?.Id).toBe(30);
    expect(pickOperation(ops.slice(0, 2))?.Id).toBe(6);
    expect(pickOperation(ops.slice(0, 1))?.Id).toBe(5);
    expect(pickOperation([{ Id: 7, Nombre: 'Encuesta de población activa' }])?.Id).toBe(7);
    expect(pickOperation([{ Id: 7, Nombre: 'IPC' }])).toBeUndefined();
  });
});

describe('pickTable', () => {
  it('elige la tabla nacional de ocupados por sector, trimestral si hay varias', () => {
    const tablas = [
      table(1, 'Ocupados por comunidad autónoma y sector'),
      table(2, 'Ocupados por provincia y sector'),
      table(3, 'Ocupados por sector. Anual', 1),
      table(4, 'Ocupados por sector. Trimestral'),
      table(5, 'Parados por sector'),
    ];
    expect(pickTable(tablas)?.Id).toBe(4);
    expect(pickTable(tablas.slice(0, 3))?.Id).toBe(3);
    expect(pickTable(tablas.slice(0, 2))?.Id).toBe(1);
    expect(pickTable([table(5, 'Parados por sector'), table(6, 'Ocupados por rama')])).toBeUndefined();
  });
});

describe('choose', () => {
  const sectores = [value(1, 'Total'), value(2, 'Servicios'), value(3, 'Agricultura'), value(4, 'Construcción'), value(5, 'Industria')];
  it('en el grupo de sectores elige los 4, en orden de apilado', () => {
    expect(choose('Sectores económicos', sectores).map((v) => v.Id)).toEqual([3, 5, 4, 2]);
    expect(choose('Sectores económicos', sectores.slice(0, 3)).map((v) => v.Id)).toEqual([3, 2]);
  });
  it('en sexo elige ambos sexos o el total', () => {
    expect(choose('Sexo', [value(1, 'Hombres'), value(2, 'Ambos sexos')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Sexo', [value(1, 'Hombres'), value(2, 'Total')]).map((v) => v.Id)).toEqual([2]);
  });
  it('en el tipo de dato elige el dato base y, si no, el primero que no sea porcentaje ni variación', () => {
    expect(choose('Tipo de dato', [value(1, 'Porcentaje'), value(2, 'Dato base')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Tipo de dato', [value(1, 'Valores absolutos')]).map((v) => v.Id)).toEqual([1]);
    expect(choose('Tipo de dato', [value(1, 'Porcentaje'), value(2, 'Variación anual'), value(3, 'Miles')]).map((v) => v.Id)).toEqual([3]);
    expect(choose('Tipo de dato', [value(1, 'Porcentaje')])).toEqual([]);
  });
  it('en cualquier otro grupo elige el total', () => {
    expect(choose('Nacional', [value(1, 'Andalucía'), value(2, 'Total Nacional')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Otro', [value(1, 'Andalucía')]).map((v) => v.Id)).toEqual([1]);
  });
});

describe('tvOf', () => {
  const groups: GroupsResp = { results_by_table: [{ table_id: '7', selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Sectores' }] }] };
  const values = (sectores: string[]): ValuesResp => ({
    results: [
      { table_id: '7', group_id: '1', selected_values: [{ Id: 10, FK_Variable: 100, Nombre: 'Ambos sexos' }] },
      { table_id: '7', group_id: '2', selected_values: sectores.map((Nombre, i) => ({ Id: 20 + i, FK_Variable: 200, Nombre })) },
      { table_id: '8', group_id: '1', selected_values: [{ Id: 99, FK_Variable: 1, Nombre: 'Ambos sexos' }] },
    ],
  });
  it('arma FK_Variable:Id con los objetos devueltos, solo de la tabla pedida', () => {
    expect(tvOf(groups, values(['Agricultura', 'Industria', 'Construcción', 'Servicios']), '7')).toEqual(['100:10', '200:20', '200:21', '200:22', '200:23']);
  });
  it('lanza si falta algún sector', () => {
    expect(() => tvOf(groups, values(['Agricultura', 'Industria', 'Servicios']), '7')).toThrow('4 sectores');
    expect(() => tvOf({ results_by_table: [] }, values([]), '7')).toThrow('4 sectores');
  });
});

describe('urlOf', () => {
  it('usa la dirección de la fuente si es del INE y, si no, la construye con el id', () => {
    expect(urlOf('https://www.ine.es/jaxiT3/Tabla.htm?t=1', '2')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=1');
    expect(urlOf('https://evil.test/', '2')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=2');
    const http = new URL('https://www.ine.es/x');
    http.protocol = 'http:';
    expect(urlOf(http.href, '2')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=2');
    expect(urlOf(undefined, '2')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=2');
  });
});

describe('fetchOcupados', () => {
  it('hace las 5 llamadas en orden con los ids devueltos y da los 4 sectores por trimestre', async () => {
    const fake = fakeMcp(() => epaFixtures());
    const opts = await connect({ url: 'u', fetcher: fake.fetcher });
    const o = await fetchOcupados(opts, new Date('2026-12-18T10:00:00Z'));
    expect(fake.calls).toEqual(['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data']);
    expect(fake.args[1]).toEqual({ operations: [{ operation_id: '30', queries: ['ocupados', 'sector', 'nacional'] }] });
    expect(fake.args[2]).toEqual({ requests: [{ table_id: '4128' }] });
    expect(fake.args[3]).toEqual({ det: 0, requests: [{ table_id: '4128', group_id: '1' }, { table_id: '4128', group_id: '2' }, { table_id: '4128', group_id: '3' }] });
    expect(fake.args[4]).toEqual({ requests: [{ table_id: '4128', tv: ['11:102', '12:202', '12:204', '12:203', '12:201', '13:301'], nult: 40 }] });
    expect(o.datos).toHaveLength(11);
    expect(o.desde).toBe('2024-T1');
    expect(o.hasta).toBe('2026-T3');
    expect(o.fecha_descarga).toBe('2026-12-18');
    expect(o.fuente_url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=4128');
    expect(o.datos[0]).toEqual({ periodo: '2024-T1', agricultura: 790, industria: 2960, construccion: 1490, servicios: 17300 });
  });
  it('downloadOcupados abre la sesión por su cuenta', async () => {
    const o = await downloadOcupados({ url: 'u', fetcher: fakeMcp(() => epaFixtures(3)).fetcher });
    expect(o.datos).toHaveLength(4);
  });
  it('falla si la operación o la tabla no existen', async () => {
    const sinOp = epaFixtures();
    (sinOp[0] as { operations: unknown[] }).operations = [];
    await expect(downloadOcupados({ url: 'u', fetcher: fakeMcp(() => sinOp).fetcher })).rejects.toThrow('incompleta');
    const sinTabla = epaFixtures();
    (sinTabla[1] as { results_by_operation: unknown[] }).results_by_operation = [];
    await expect(downloadOcupados({ url: 'u', fetcher: fakeMcp(() => sinTabla).fetcher })).rejects.toThrow('incompleta');
  });
  it('toma la primera respuesta de datos si ninguna trae el id de la tabla', async () => {
    const fx = epaFixtures();
    (fx[4] as unknown as { results: Array<{ table_id?: string }> }).results.forEach((r) => delete r.table_id);
    expect((await downloadOcupados({ url: 'u', fetcher: fakeMcp(() => fx).fetcher })).datos).toHaveLength(11);
  });
  it('falla si no hay respuesta de datos ni grupos', async () => {
    const fx = epaFixtures();
    (fx[4] as unknown as { results: unknown[] }).results = [];
    await expect(downloadOcupados({ url: 'u', fetcher: fakeMcp(() => fx).fetcher })).rejects.toThrow('incompleta');
    const sinGrupos = epaFixtures();
    (sinGrupos[2] as unknown as { results_by_table: unknown[] }).results_by_table = [];
    await expect(downloadOcupados({ url: 'u', fetcher: fakeMcp(() => sinGrupos).fetcher })).rejects.toThrow('4 sectores');
  });
});

describe('fetchOcupados: cada paso toma lo de su tabla y operación', () => {
  it('registra cada llamada con la etiqueta «epa»', async () => {
    const log: string[] = [];
    const fake = fakeMcp(() => epaFixtures());
    await fetchOcupados({ ...(await connect({ url: 'u', fetcher: fake.fetcher })), log: (_n, s) => log.push(s) });
    expect(log).toEqual(['epa', 'epa', 'epa', 'epa', 'epa']);
  });
  it('ignora lo que venga antes de otra operación o de otra tabla', async () => {
    const fx = epaFixtures();
    const ops = (fx[1] as { results_by_operation: unknown[] }).results_by_operation;
    ops.unshift({ operation_id: '99', tables: [table(777, 'Ocupados por sector. Otra')] });
    const groups = (fx[2] as { results_by_table: unknown[] }).results_by_table;
    groups.unshift({ table_id: '777', selected_variables: [{ Id: 9, Nombre: 'Otra' }] });
    const data = (fx[4] as unknown as { results: Array<Record<string, unknown>> }).results;
    data.unshift({ ...(data[0] as Record<string, unknown>), table_id: '777', results: [] });
    const fake = fakeMcp(() => fx);
    const o = await downloadOcupados({ url: 'u', fetcher: fake.fetcher });
    expect(fake.args[2]).toEqual({ requests: [{ table_id: '4128' }] });
    expect(fake.args[3]).toMatchObject({ requests: [{ table_id: '4128', group_id: '1' }, { table_id: '4128', group_id: '2' }, { table_id: '4128', group_id: '3' }] });
    expect(o.datos).toHaveLength(11);
  });
});

describe('tvOf y choose: casos límite', () => {
  it('usa los nombres de los grupos de la tabla pedida, no de otra', () => {
    const groups: GroupsResp = {
      results_by_table: [
        { table_id: '8', selected_variables: [{ Id: 1, Nombre: 'Sectores' }, { Id: 2, Nombre: 'Sexo' }] },
        { table_id: '7', selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Sectores' }] },
      ],
    };
    const values: ValuesResp = {
      results: [
        { table_id: '7', group_id: '1', selected_values: [{ Id: 10, FK_Variable: 100, Nombre: 'Ambos sexos' }] },
        { table_id: '7', group_id: '2', selected_values: ['Agricultura', 'Industria', 'Construcción', 'Servicios'].map((Nombre, i) => ({ Id: 20 + i, FK_Variable: 200, Nombre })) },
      ],
    };
    expect(tvOf(groups, values, '7')).toEqual(['100:10', '200:20', '200:21', '200:22', '200:23']);
  });
  it('en otro grupo el total es el que empieza por «Total»', () => {
    expect(choose('Otro', [value(1, 'Subtotal norte'), value(2, 'Total')]).map((v) => v.Id)).toEqual([2]);
  });
});
