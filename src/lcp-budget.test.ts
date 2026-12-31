import { describe, expect, it } from 'vitest';
import { evaluateLcp, fmtSeconds, lcpMsOf, LCP_BUDGET_S, medianLcpMs, msToSeconds } from './lcp-budget.js';

describe('presupuesto de LCP', () => {
  it('muestra la cifra en segundos y no falla con 2,1 s', () => {
    const v = evaluateLcp(2.1);
    expect(v.ok).toBe(true);
    expect(v.log).toBe('LCP de la portada (Lighthouse, móvil): 2,1 s');
    expect(v.message).toBe('');
    expect(v.overS).toBe(0);
  });
  it('falla con 3,1 s por 0,6 s', () => {
    const v = evaluateLcp(3.1);
    expect(v.ok).toBe(false);
    expect(v.log).toContain('3,1 s');
    expect(v.message).toBe('Se superó el presupuesto de LCP de 2,5 s por 0,6 s');
    expect(v.overS).toBeCloseTo(0.6, 10);
  });
  it('falla con 2,6 s por 0,1 s', () => {
    expect(evaluateLcp(2.6).message).toBe('Se superó el presupuesto de LCP de 2,5 s por 0,1 s');
  });
  it('2,5 s exactos y 1,8 s no fallan', () => {
    expect(evaluateLcp(2.5).ok).toBe(true);
    expect(evaluateLcp(2.5).message).toBe('');
    expect(evaluateLcp(1.8).ok).toBe(true);
  });
  it('un exceso minúsculo sigue diciendo al menos 0,1 s', () => {
    const v = evaluateLcp(2.51);
    expect(v.ok).toBe(false);
    expect(v.message).toContain('por 0,1 s');
  });
  it('convierte y formatea', () => {
    expect(LCP_BUDGET_S).toBe(2.5);
    expect(msToSeconds(2100)).toBeCloseTo(2.1, 10);
    expect(fmtSeconds(2)).toBe('2,0 s');
  });
  it('mediana de mediciones', () => {
    expect(medianLcpMs([3000, 1000, 2000])).toBe(2000);
    expect(medianLcpMs([1000, 2000, NaN])).toBe(1500);
    expect(medianLcpMs([4000, 1000, 3000, 2000])).toBe(2500);
    expect(medianLcpMs([1200])).toBe(1200);
    expect(() => medianLcpMs([])).toThrow('No hay ninguna medición de LCP');
  });
  it('lee el LCP del informe', () => {
    expect(lcpMsOf({ audits: { 'largest-contentful-paint': { numericValue: 2100 } } })).toBe(2100);
    expect(() => lcpMsOf({})).toThrow('no trae el LCP');
    expect(() => lcpMsOf(null)).toThrow('no trae el LCP');
  });
});
