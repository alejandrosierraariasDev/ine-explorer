import { describe, expect, it, vi } from 'vitest';
import type { IpcRecord } from './ipc-data.js';
import { deadlineOf, diff, estadoOf, fail, succeed, withDeadline, DOWNLOAD_DEADLINE_MS } from './ipc-state.js';

const rec = (periodo: string, valor: number): IpcRecord => ({ indicador: 'i', territorio: 't', periodo, valor, unidad: '%', fuente: 'f', fecha_descarga: '2026-11-15' });
const BASE = [rec('2026-08', 2.1), rec('2026-09', 2.5)];

describe('diff', () => {
  it('reports new periods and revised values in order, and nothing when equal', () => {
    expect(diff(BASE, BASE.map((r) => ({ ...r })))).toEqual([]);
    expect(diff(BASE, [rec('2026-08', 2.3), rec('2026-09', 2.5), rec('2026-10', 3)])).toEqual([
      { tipo: 'revisado', periodo: '2026-08', antes: 2.1, ahora: 2.3 },
      { tipo: 'nuevo', periodo: '2026-10' },
    ]);
  });
});

describe('succeed / fail', () => {
  it('has no changes on the first download and replaces them on the next one', () => {
    const first = succeed(undefined, BASE, '2026-11-15');
    expect(first).toEqual({ records: BASE, fecha: '2026-11-15', fallo: false, cambios: [] });
    const next = succeed(first, [...BASE, rec('2026-10', 3)], '2026-11-20');
    expect(next.cambios).toEqual([{ tipo: 'nuevo', periodo: '2026-10' }]);
    expect(succeed(next, next.records, '2026-11-21').cambios).toEqual([]);
  });
  it('keeps data and date when the update fails, and drops the previous changes (a failed attempt is an update too)', () => {
    const ok = succeed(succeed(undefined, BASE, '2026-11-15'), [...BASE, rec('2026-10', 3)], '2026-11-16');
    expect(ok.cambios).toHaveLength(1);
    const failed = fail(ok);
    expect(failed).toEqual({ ...ok, fallo: true, cambios: [] });
    expect(failed.records).toBe(ok.records);
    expect(estadoOf(fail(failed))).toEqual({ ultima_descarga: '2026-11-16', fallo: true, cambios: [] });
  });
});

describe('withDeadline', () => {
  it('rejects when the promise does not settle in time and passes through otherwise', async () => {
    vi.useFakeTimers();
    const slow = withDeadline(new Promise<never>(() => undefined), DOWNLOAD_DEADLINE_MS);
    const caught = slow.catch((e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(DOWNLOAD_DEADLINE_MS - 1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await caught).toBe('El INE no responde a tiempo');
    await expect(withDeadline(Promise.resolve(7), 1000)).resolves.toBe(7);
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
    expect(DOWNLOAD_DEADLINE_MS).toBe(30_000);
  });
});


describe('deadlineOf', () => {
  it('reads INE_TIMEOUT_SECONDS when it is a positive number and falls back to 30 s otherwise', () => {
    expect(deadlineOf({})).toBe(30_000);
    expect(deadlineOf({ INE_TIMEOUT_SECONDS: '' })).toBe(30_000);
    expect(deadlineOf({ INE_TIMEOUT_SECONDS: '3' })).toBe(3_000);
    expect(deadlineOf({ INE_TIMEOUT_SECONDS: '0.5' })).toBe(500);
    expect(deadlineOf({ INE_TIMEOUT_SECONDS: '0' })).toBe(30_000);
    expect(deadlineOf({ INE_TIMEOUT_SECONDS: '-4' })).toBe(30_000);
    expect(deadlineOf({ INE_TIMEOUT_SECONDS: 'abc' })).toBe(30_000);
    expect(deadlineOf({ INE_TIMEOUT_SECONDS: 'Infinity' })).toBe(30_000);
  });
});
