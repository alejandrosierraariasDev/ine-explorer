import { describe, expect, it } from 'vitest';
import { fakeMcp, fixtures, type Fixtures } from '../tests/fake.js';
import { dayOf, downloadIpc, FUENTE, INDICADOR, TABLE_URL, TERRITORIO, toRecords, UNIDAD } from './ipc-data.js';
import type { Obs } from './points.js';
import { tvFor } from './steps.js';

const NOW = new Date('2026-12-19T10:00:00Z');
const obs = (Anyo: number, code: string, Valor: number): Obs => ({ Anyo, Valor, Periodo: { Codigo: code } });

describe('toRecords', () => {
  it('builds the seven fields, oldest first, with the download day', () => {
    const r = toRecords([obs(2026, '10', 3.1), obs(2026, '09', 2.9), obs(2025, '12', 2.8)], NOW);
    expect(r.map((x) => x.periodo)).toEqual(['2025-12', '2026-09', '2026-10']);
    expect(r[2]).toEqual({
      indicador: INDICADOR,
      territorio: TERRITORIO,
      periodo: '2026-10',
      valor: 3.1,
      unidad: UNIDAD,
      fuente: FUENTE,
      fecha_descarga: '2026-12-19',
    });
    expect(FUENTE).toContain(TABLE_URL);
    expect(Object.keys(r[0] ?? {})).toHaveLength(7);
  });
  it('skips observations without year, value or a month code', () => {
    const bad: Obs[] = [{ Valor: 1, Periodo: { Codigo: '01' } }, { Anyo: 2026, Periodo: { Codigo: '01' } }, obs(2026, '13', 1), obs(2026, '00', 1), { Anyo: 2026, Valor: 1 }, obs(2026, 'T1', 1)];
    expect(toRecords([...bad, obs(2026, '01', 0.5)], NOW)).toHaveLength(1);
    expect(() => toRecords(bad, NOW)).toThrow('El INE no devolvió');
  });
  it('formats the day in UTC', () => {
    expect(dayOf(new Date('2026-01-02T23:59:59Z'))).toBe('2026-01-02');
  });
});

describe('tvFor with a data-type choice', () => {
  it('picks the annual variation instead of the index', () => {
    const [, , groups, values] = fixtures();
    expect(tvFor('76125', groups, values)).toEqual(['762:304092', '3:83']);
    expect(tvFor('76125', groups, values, /^Variación anual$/)).toEqual(['762:304092', '3:74']);
  });
});

describe('downloadIpc', () => {
  const withData = (data: Obs[]) => (): Fixtures => {
    const fx = fixtures();
    const entry = fx[4].results[0] as unknown as { results: Array<{ Data: Obs[] }> };
    entry.results = [{ Data: data }];
    return fx;
  };
  it('asks the MCP for the annual variation and returns the records', async () => {
    const fake = fakeMcp(withData([obs(2026, '10', 3.1), obs(2026, '09', 2.9)]));
    const r = await downloadIpc({ url: 'u', fetcher: fake.fetcher }, NOW);
    expect(r.map((x) => [x.periodo, x.valor])).toEqual([['2026-09', 2.9], ['2026-10', 3.1]]);
    expect(fake.calls).toHaveLength(5);
    const last = fake.args[4] as { requests: Array<{ table_id: string; tv: string[]; nult: number }> };
    expect(last.requests).toEqual([{ table_id: '76125', tv: ['762:304092', '3:74'], nult: 100 }]);
  });
  it('fails when the INE returns no entry or no data', async () => {
    await expect(downloadIpc({ url: 'u', fetcher: fakeMcp(withData([])).fetcher }, NOW)).rejects.toThrow();
    const none = (): Fixtures => {
      const fx = fixtures();
      fx[4] = { results: [] };
      return fx;
    };
    await expect(downloadIpc({ url: 'u', fetcher: fakeMcp(none).fetcher }, NOW)).rejects.toThrow();
    const noResults = (): Fixtures => {
      const fx = fixtures();
      (fx[4].results[0] as unknown as { results: unknown[] }).results = [];
      return fx;
    };
    await expect(downloadIpc({ url: 'u', fetcher: fakeMcp(noResults).fetcher }, NOW)).rejects.toThrow();
  });
});
