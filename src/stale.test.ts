import { describe, expect, it } from 'vitest';
import { isStale } from './stale.js';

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
