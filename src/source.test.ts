import { expect, it } from 'vitest';
import { fixtures } from '../tests/fake.js';
import { buildSource, resolveFilters, type DataEntry } from './source.js';
import type { GroupsResp, ValuesResp } from './steps.js';

const [, , groups, values, data] = fixtures();
const entry = data.results[0] as DataEntry;

it('resolves filters only inside their own table', () => {
  expect(resolveFilters(entry, groups, values)).toEqual([
    { group: 'Grupos ECOICOP ver.2', value: 'Índice general' },
    { group: 'Tipo de dato', value: 'Índice' },
  ]);
  const other = { ...entry, table_id: 'zzz' };
  expect(resolveFilters(other, groups, values)).toEqual([]);
  expect(resolveFilters({ ...entry, source: { ...entry.source, applied_filters: ['1:1'] } }, groups, values)).toEqual([]);
  expect(resolveFilters(entry, { results_by_table: [] }, values)).toEqual([]);
});

it('builds the source with period from the latest point', () => {
  const s = buildSource('ipc', entry, groups, values);
  expect(s).toMatchObject({ series: 'ipc', operation: 'Índice de Precios de Consumo (IPC)', url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=76125' });
  expect(s.period).toEqual({ label: 'octubre 2026', iso: '2026-10' });
  expect(s.updated).toBe('2026-10-01T00:00:00.000+02:00');
  const empty = buildSource('ipc', { ...entry, results: [] }, groups, values);
  expect(empty.period).toBeUndefined();
  expect(empty.updated).toBeUndefined();
});

it('matches FK_Variable and Id together, per group of the same table', () => {
  const g: GroupsResp = {
    results_by_table: [
      { table_id: 'A', selected_variables: [{ Id: 1, Nombre: 'GA' }] },
      { table_id: 'B', selected_variables: [{ Id: 1, Nombre: 'GB' }] },
    ],
  };
  const v: ValuesResp = {
    results: [
      { table_id: 'B', group_id: '1', selected_values: [{ Id: 5, FK_Variable: 1, Nombre: 'otra tabla' }] },
      { table_id: 'A', group_id: '1', selected_values: [{ Id: 5, FK_Variable: 2, Nombre: 'otro FK' }, { Id: 6, FK_Variable: 1, Nombre: 'otro Id' }, { Id: 5, FK_Variable: 1, Nombre: 'bueno' }] },
    ],
  };
  const e = { ...entry, table_id: 'A', source: { ...entry.source, applied_filters: ['1:5'] } };
  expect(resolveFilters(e, g, v)).toEqual([{ group: 'GA', value: 'bueno' }]);
});
