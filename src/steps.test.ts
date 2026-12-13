import { describe, expect, it } from 'vitest';
import { fixtures } from '../tests/fake.js';
import { findOperation, operationIds, PLANS, pickTable, pickTables, tvFor, valueRequests, type GroupsResp, type TablesResp, type ValuesResp } from './steps.js';

const [s1, s2, s3, s4] = fixtures();

describe('operation and table choices', () => {
  it('chooses IPC (not IPCA) and ETCL operations', () => {
    expect(operationIds(s1)).toEqual(['25', '303']);
    expect(() => operationIds({ operations: [] })).toThrow();
  });
  it('chooses the first table returned for each operation', () => {
    expect(pickTables(s2, ['25', '303']).map((t) => t.Id)).toEqual([76125, 6030]);
    const renamed: TablesResp = { results_by_operation: [{ operation_id: '25', tables: [{ Id: 1, Nombre: 'Tabla de prueba IPC', FK_Periodicidad: 1 }] }, { operation_id: '303', tables: [{ Id: 99999, Nombre: 'Otra', FK_Periodicidad: 3 }] }] };
    expect(pickTables(renamed, ['25', '303']).map((t) => t.Id)).toEqual([1, 99999]);
    const empty: TablesResp = { results_by_operation: [{ operation_id: '25', tables: [] }, s2.results_by_operation[1]!] };
    expect(() => pickTables(empty, ['25', '303'])).toThrow();
    expect(() => pickTables(s2, ['25', '999'])).toThrow();
  });
  it('prefers the plan periodicity and falls back to the first table', () => {
    const [ipc] = PLANS;
    const t = (Id: number, FK_Periodicidad: number) => ({ Id, Nombre: 'x', FK_Periodicidad });
    expect(pickTable([t(1, 12), t(2, 1), t(3, 1)], ipc!)?.Id).toBe(2);
    expect(pickTable([t(1, 12), t(2, 3)], ipc!)?.Id).toBe(1);
    expect(pickTable([], ipc!)).toBeUndefined();
  });
  it('finds the operation by id, then code, then name', () => {
    const [ipc, sal] = PLANS;
    const o = (Id: number, Nombre: string, Codigo?: string) => ({ Id, Nombre, Codigo });
    expect(findOperation([o(1, 'Índice de Precios de Consumo (IPC)', 'IPC'), o(25, 'Otra')], ipc!)?.Id).toBe(25);
    expect(findOperation([o(1, 'Índice (IPC)'), o(2, 'Operación de prueba', 'ETCL')], sal!)?.Id).toBe(2);
    expect(findOperation([o(1, 'Nada', 'IPCA'), o(7, 'Encuesta Trimestral de Coste Laboral')], sal!)?.Id).toBe(7);
    expect(findOperation([o(1, 'Nada', 'IPCA')], ipc!)).toBeUndefined();
    expect(findOperation([o(9, 'Tabla de prueba', 'IPCA'), o(8, 'Otra', 'IPC')], ipc!)?.Id).toBe(8);
    expect(operationIds({ operations: [o(303, 'Operación de prueba'), o(25, 'IPC sin paréntesis')] })).toEqual(['25', '303']);
  });
});

describe('value choices', () => {
  it('requests every group with the recorded queries', () => {
    const tables = pickTables(s2, ['25', '303']);
    expect(valueRequests(tables, s3)).toStrictEqual([
      { table_id: '76125', group_id: '155577', queries: ['general'] },
      { table_id: '76125', group_id: '155578' },
      { table_id: '6030', group_id: '54255', queries: ['industria construcción servicios'] },
      { table_id: '6030', group_id: '54256', queries: ['coste salarial total'] },
    ]);
    expect(valueRequests(tables, { results_by_table: [] })).toStrictEqual([]);
  });
  it('builds tv from FK_Variable and Id of the returned value', () => {
    expect(tvFor('76125', s3, s4)).toEqual(['762:304092', '3:83']);
    expect(tvFor('6030', s3, s4)).toEqual(['506:284446', '230:12086']);
  });
  it('takes the first value of unknown groups and fails without values', () => {
    const groups: GroupsResp = { results_by_table: [{ table_id: '1', selected_variables: [{ Id: 1, Nombre: 'Otro' }] }] };
    const values: ValuesResp = { results: [{ table_id: '1', group_id: '1', selected_values: [{ Id: 5, FK_Variable: 9, Nombre: 'x' }] }] };
    expect(tvFor('1', groups, values)).toEqual(['9:5']);
    expect(() => tvFor('1', groups, { results: [{ table_id: '1', group_id: '1', selected_values: [] }] })).toThrow();
    expect(tvFor('2', groups, values)).toEqual([]);
    expect(tvFor('1', { results_by_table: [] }, values)).toEqual(['9:5']);
  });
  it('matches each value result with its own group of the table', () => {
    const groups: GroupsResp = { results_by_table: [{ table_id: '1', selected_variables: [{ Id: 1, Nombre: 'Otro' }, { Id: 2, Nombre: 'Tipo de dato' }] }] };
    const v = (Id: number, Nombre: string) => ({ Id, FK_Variable: 3, Nombre });
    const values: ValuesResp = { results: [{ table_id: '1', group_id: '2', selected_values: [v(84, 'Variación mensual'), v(83, 'Índice')] }] };
    expect(tvFor('1', groups, values)).toEqual(['3:83']);
  });
  it('takes the first value of a «Sector» group', () => {
    const groups: GroupsResp = { results_by_table: [{ table_id: '99999', selected_variables: [{ Id: 1, Nombre: 'Sector' }] }] };
    const values: ValuesResp = { results: [{ table_id: '99999', group_id: '1', selected_values: [{ Id: 5, FK_Variable: 9, Nombre: 'Servicios' }, { Id: 6, FK_Variable: 9, Nombre: 'Industria' }] }] };
    expect(tvFor('99999', groups, values)).toEqual(['9:5']);
    expect(valueRequests([{ Id: 99999, Nombre: 'x', FK_Periodicidad: 3 }], groups)).toStrictEqual([{ table_id: '99999', group_id: '1' }]);
  });
});

describe('tv per table', () => {
  it('uses each table own groups and picks exactly the «Índice» value', () => {
    const groups: GroupsResp = {
      results_by_table: [
        { table_id: '1', selected_variables: [{ Id: 1, Nombre: 'Tipo de dato' }] },
        { table_id: '2', selected_variables: [{ Id: 1, Nombre: 'Otro grupo' }] },
      ],
    };
    const v = (Id: number, Nombre: string) => ({ Id, FK_Variable: 3, Nombre });
    const values: ValuesResp = {
      results: [
        { table_id: '2', group_id: '1', selected_values: [v(10, 'Primero'), v(11, 'Índice')] },
        { table_id: '1', group_id: '1', selected_values: [v(1, 'Índice armonizado'), v(2, 'Variación Índice'), v(83, 'Índice')] },
      ],
    };
    expect(tvFor('1', groups, values)).toEqual(['3:83']);
    expect(tvFor('2', groups, values)).toEqual(['3:10']);
  });
  it('requests nothing for groups of other tables', () => {
    const tables = pickTables(s2, ['25', '303']);
    const groups: GroupsResp = { results_by_table: [{ table_id: '76125', selected_variables: [{ Id: 5, Nombre: 'X' }] }] };
    expect(valueRequests(tables, groups)).toStrictEqual([{ table_id: '76125', group_id: '5' }]);
  });
});
