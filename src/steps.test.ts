import { describe, expect, it } from 'vitest';
import { fixtures } from '../tests/fake.js';
import { operationIds, pickTables, tvFor, valueRequests, type GroupsResp, type OperationsResp, type TablesResp, type ValuesResp } from './steps.js';

const [s1, s2, s3, s4] = fixtures();

describe('step choices', () => {
  it('chooses IPC (not IPCA) and ETCL operations', () => {
    expect(operationIds(s1)).toEqual(['25', '303']);
    expect(() => operationIds({ operations: [] })).toThrow();
  });
  it('chooses the tables by name and periodicity', () => {
    expect(pickTables(s2, ['25', '303']).map((t) => t.Id)).toEqual([76125, 6030]);
    const monthlyOnly: TablesResp = { results_by_operation: [{ operation_id: '25', tables: [{ Id: 1, Nombre: 'general y de grupos ECOICOP', FK_Periodicidad: 3 }] }, s2.results_by_operation[1]!] };
    expect(() => pickTables(monthlyOnly, ['25', '303'])).toThrow();
  });
  it('requests every group with the recorded queries', () => {
    const tables = pickTables(s2, ['25', '303']);
    expect(valueRequests(tables, s3)).toEqual([
      { table_id: '76125', group_id: '155577', queries: ['general'] },
      { table_id: '76125', group_id: '155578' },
      { table_id: '6030', group_id: '54255', queries: ['industria construcción servicios'] },
      { table_id: '6030', group_id: '54256', queries: ['coste salarial total'] },
    ]);
    expect(valueRequests(tables, { results_by_table: [] })).toEqual([]);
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
    expect(valueRequests(tables, groups)).toEqual([{ table_id: '76125', group_id: '5' }]);
  });
});
