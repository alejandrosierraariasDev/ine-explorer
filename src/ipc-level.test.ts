import { describe, expect, it } from 'vitest';
import { fakeMcp, fixtures } from '../tests/fake.js';
import { isRateSeries, levelsFromRates, RATE_LIMIT, yearLevels } from './ipc-level.js';
import type { Obs } from './points.js';
import { buildPage } from './server.js';

const obs = (Anyo: number, Valor: unknown): Obs => ({ Anyo, Valor: Valor as number, Periodo: { Codigo: '01' } });

describe('isRateSeries', () => {
  it('reads the series name: any «Variación» (with or without accent, any case) is a rate', () => {
    const levels = [obs(2025, 105)];
    expect(isRateSeries({ Nombre: 'Nacional. Índice general. Variación anual. ', Data: levels })).toBe(true);
    expect(isRateSeries({ Nombre: 'NACIONAL. VARIACION MENSUAL', Data: levels })).toBe(true);
    expect(isRateSeries({ Nombre: 'Nacional. Índice general. Índice. ', Data: levels })).toBe(false);
  });

  it('without a telling name, values below the limit are rates and a level reaches it', () => {
    expect(RATE_LIMIT).toBe(30);
    expect(isRateSeries({ Data: [obs(2025, 2.1), obs(2025, -29.9)] })).toBe(true);
    expect(isRateSeries({ Data: [obs(2025, 2.1), obs(2025, 30)] })).toBe(false);
    expect(isRateSeries({ Data: [obs(2025, 2.1), obs(2025, -30)] })).toBe(false);
  });

  it('ignores values that are not numbers', () => {
    expect(isRateSeries({ Data: [obs(2025, 'n/d'), obs(2025, 1.5)] })).toBe(true);
    expect(isRateSeries({ Data: [obs(2025, 'n/d'), obs(2025, 104)] })).toBe(false);
  });
});

describe('levelsFromRates', () => {
  it('starts at 100 and chains each year on the previous one with its mean rate, in year order', () => {
    const out = levelsFromRates(new Map([[2026, 5], [2024, 7], [2025, 2]]));
    expect([...out.keys()]).toEqual([2024, 2025, 2026]);
    expect(out.get(2024)).toBe(100);
    expect(out.get(2025)).toBeCloseTo(102, 10);
    expect(out.get(2026)).toBeCloseTo(107.1, 10);
  });

  it('a negative rate lowers the level; no years, no levels', () => {
    expect(levelsFromRates(new Map([[2020, 3], [2021, -1]])).get(2021)).toBeCloseTo(99, 10);
    expect(levelsFromRates(new Map()).size).toBe(0);
  });
});

describe('yearLevels', () => {
  it('keeps the yearly means of a level series as they are', () => {
    const out = yearLevels({ Nombre: 'Índice', Data: [obs(2025, 104), obs(2025, 106), obs(2026, 108)] });
    expect([...out]).toEqual([[2025, 105], [2026, 108]]);
  });

  it('chains a rate series into levels from its yearly mean rates', () => {
    const out = yearLevels({ Data: [obs(2026, 3), obs(2026, 1), obs(2025, 4), obs(2025, 6)] });
    expect([...out.keys()]).toEqual([2025, 2026]);
    expect(out.get(2025)).toBe(100);
    expect(out.get(2026)).toBeCloseTo(102, 10);
  });

  it('without a series there are no years', () => {
    expect(yearLevels(undefined).size).toBe(0);
    expect(yearLevels({}).size).toBe(0);
  });
});

/** Las respuestas grabadas con la serie del IPC sustituida por tasas de variación anual de ~2 % (doble de pruebas). */
function withRates(): ReturnType<typeof fixtures> {
  const fx = fixtures();
  const ipc = fx[4].results[0]?.results[0] as { Data: Array<{ Valor: number }> };
  ipc.Data.forEach((o, i) => {
    o.Valor = 1.5 + (i % 7) / 10;
  });
  return fx;
}

describe('portada when the INE sends the IPC as annual rates', () => {
  it('shows a credible IPC (a few points over 100), never rates read as levels', async () => {
    const page = await buildPage({ url: 'u', fetcher: fakeMcp(withRates).fetcher }, new Date('2026-12-01T12:00:00Z'));
    const ipc = [...page.chart.matchAll(/data-testid="marcador-ipc"[^>]*data-valor="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(ipc).toHaveLength(3);
    expect(ipc[0]).toBe(100);
    for (const v of ipc) expect(v).toBeLessThan(110);
    expect(page.figure?.text).toMatch(/^[+\u2212]\d,\d %$/);
  });

  it('with the recorded index answer the portada is the same as before', async () => {
    const page = await buildPage({ url: 'u', fetcher: fakeMcp(fixtures).fetcher }, new Date('2026-12-01T12:00:00Z'));
    const ipc = [...page.chart.matchAll(/data-testid="marcador-ipc"[^>]*data-valor="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(ipc).toEqual([100, 101.6, 105]);
    expect(page.figure?.text).toBe('+0,8 %');
  });
});
