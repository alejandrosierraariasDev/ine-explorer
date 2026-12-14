import { describe, expect, it } from 'vitest';
import { isStale, latestLabel } from './stale.js';
import type { SeriesSource } from './source.js';

const now = new Date('2026-12-13T00:00:00Z');
const ago = (d: number): string => new Date(now.getTime() - d * 86_400_000).toISOString();

describe('isStale', () => {
  it('límite 365 vs 366 días', () => {
    expect(isStale([ago(365)], now)).toBe(false);
    expect(isStale([ago(366)], now)).toBe(true);
  });
  it('respeta maxAgeDays', () => {
    expect(isStale([ago(10)], now, 5)).toBe(true);
    expect(isStale([ago(10)], now, 20)).toBe(false);
  });
  it('ignora fechas ausentes o ilegibles', () => {
    expect(isStale([undefined, 'xx'], now)).toBe(false);
    expect(isStale([], now)).toBe(false);
  });
  it('basta una serie antigua', () => {
    expect(isStale([ago(1), ago(500)], now)).toBe(true);
    expect(isStale([undefined, ago(500)], now)).toBe(true);
  });
});

const src = (label: string, updated?: string, withPeriod = true): SeriesSource => ({
  series: 's',
  operation: 'o',
  table: 't',
  url: 'u',
  filters: [],
  updated,
  period: withPeriod ? { label, iso: '2023-01' } : undefined,
});

describe('latestLabel', () => {
  const A = src('a', '2023-01-01T00:00:00Z');
  const B = src('b', '2023-06-01T00:00:00Z');
  it('vacío', () => {
    expect(latestLabel([])).toBeUndefined();
  });
  it('la más reciente', () => {
    expect(latestLabel([A, B])).toBe('b');
    expect(latestLabel([B, A])).toBe('b');
  });
  it('ignora sin fecha o sin periodo', () => {
    expect(latestLabel([src('b'), A])).toBe('a');
    expect(latestLabel([src('b', '2023-06-01T00:00:00Z', false), A])).toBe('a');
  });
});
