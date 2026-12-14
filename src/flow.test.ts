import { expect, it, vi } from 'vitest';
import { fakeMcp, fixtures } from '../tests/fake.js';
import { fetchSeries } from './flow.js';
import { connect } from './session.js';

async function run(fx = fixtures()) {
  const fake = fakeMcp(() => fx);
  const log = vi.fn();
  const opts = await connect({ url: 'u', fetcher: fake.fetcher, log });
  return { fake, log, out: await fetchSeries(opts) };
}

it('makes the five recorded calls with their exact arguments', async () => {
  const { fake, log } = await run();
  expect(fake.args).toEqual([
    { queries: ['IPC', 'índice de precios de consumo', 'coste laboral', 'encuesta trimestral de coste laboral'] },
    {
      operations: [
        { operation_id: '25', queries: ['general', 'nacional', 'grupos ECOICOP'] },
        { operation_id: '303', queries: ['coste salarial', 'coste laboral por trabajador', 'nacional'] },
      ],
    },
    { requests: [{ table_id: '76125' }, { table_id: '6030' }] },
    {
      det: 0,
      requests: [
        { table_id: '76125', group_id: '155577', queries: ['general'] },
        { table_id: '76125', group_id: '155578' },
        { table_id: '6030', group_id: '54255', queries: ['industria construcción servicios'] },
        { table_id: '6030', group_id: '54256', queries: ['coste salarial total'] },
      ],
    },
    {
      requests: [
        { table_id: '76125', tv: ['762:304092', '3:83'], nult: 100 },
        { table_id: '6030', tv: ['506:284446', '230:12086'], nult: 100 },
      ],
    },
  ]);
  expect(log).toHaveBeenCalledTimes(5);
  expect(log).toHaveBeenCalledWith('ine_select_operation', 'ipc+salarios');
});

it('returns each series with its own source and yearly averages', async () => {
  const { out } = await run();
  expect(out.ipc.source.series).toBe('ipc');
  expect(out.salarios.source.series).toBe('salarios');
  expect(out.ipc.source.table).toContain('ECOICOP');
  expect(out.salarios.source.table).toContain('Coste laboral');
  expect([...out.ipc.years.keys()]).toEqual([2026, 2025, 2024]);
  expect([...out.salarios.years.keys()].sort((a, b) => a - b)).toEqual(['2024', '2025', '2026'].map(Number));
  expect(out.ipc.source.period?.iso).toBe('2026-10');
  expect(out.salarios.source.period?.iso).toBe('2026-T2');
});

it('does not mix series when the data answer lists tables in another order', async () => {
  const fx = fixtures();
  fx[4].results.reverse();
  const { out } = await run(fx);
  expect(out.ipc.source.table).toContain('ECOICOP');
  expect(out.salarios.source.url).toContain('t=6030');
});

it('fails when the data answer lacks a table', async () => {
  const fx = fixtures();
  fx[4].results.pop();
  await expect(run(fx)).rejects.toThrow();
});

it('uses the data entry at the same position when table ids differ', async () => {
  const fx = fixtures();
  fx[4].results[1]!.table_id = 'otro';
  const { out } = await run(fx);
  expect(out.salarios.source.url).toContain('t=6030');
  expect(out.ipc.source.url).toContain('t=76125');
});

it('returns no years nor period when a series has no observations', async () => {
  const fx = fixtures();
  fx[4].results[0]!.results = [];
  const { out } = await run(fx);
  expect(out.ipc.years.size).toBe(0);
  expect(out.ipc.source.period).toBeUndefined();
});
