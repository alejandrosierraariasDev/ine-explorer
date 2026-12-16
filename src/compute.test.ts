import { describe, expect, it } from 'vitest';
import { compute, figure, sentence } from './compute.js';

const m = (o: Record<number, number>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));

describe('compute', () => {
  it('uses common years only', () => {
    const r = compute(m({ 2019: 1, 2020: 23000, 2021: 1, 2022: 24000 }), m({ 2020: 105, 2021: 1, 2022: 112, 2023: 9 }));
    expect(r?.first).toBe(2020);
    expect(r?.last).toBe(2022);
    expect(r?.change).toBeCloseTo(-2.17, 2);
  });
  it('undefined without common years or zeros', () => {
    expect(compute(m({ 2020: 1 }), m({ 2021: 1 }))).toBeUndefined();
    expect(compute(m({ 2020: 0, 2021: 1 }), m({ 2020: 1, 2021: 1 }))).toBeUndefined();
    expect(compute(m({ 2020: 1, 2021: 1 }), m({ 2020: 0, 2021: 1 }))).toBeUndefined();
    expect(compute(m({ 2020: 1, 2021: 1 }), m({ 2020: 1, 2021: 0 }))).toBeUndefined();
  });
  it('single common year yields zero change', () => {
    expect(compute(m({ 2020: 100 }), m({ 2020: 50 }))).toStrictEqual({ first: 2020, last: 2020, change: 0 });
  });
});

describe('sentence', () => {
  it('says perdido', () => {
    const s = sentence({ first: 2020, last: 2022, change: -2.17 });
    expect(s).toContain('perdido');
    expect(s).toContain('2,2 %');
    expect(s).toContain('2020');
  });
  it('says ganado', () => {
    expect(sentence({ first: 2020, last: 2022, change: 5.98 })).toMatch(/ganado un 6,0 %/);
    expect(sentence({ first: 2020, last: 2022, change: 0 })).toContain('ganado');
  });
});

describe('compute ordering', () => {
  it('sorts years regardless of insertion order', () => {
    const r = compute(m({ 2022: 24000, 2020: 23000, 2021: 1 }), m({ 2021: 1, 2022: 112, 2020: 105 }));
    expect([r?.first, r?.last]).toEqual([2020, 2022]);
    const r2 = compute(m({ 2021: 1, 2020: 23000, 2023: 5, 2022: 24000 }), m({ 2023: 1, 2021: 1, 2020: 105, 2022: 112 }));
    expect([r2?.first, r2?.last]).toEqual([2020, 2023]);
  });
});

describe('compute ordering many', () => {
  it.each([
    [[2023, 2021, 2020, 2022, 2019]],
    [[2019, 2020, 2021, 2022, 2023]],
    [[2023, 2022, 2021, 2020, 2019]],
    [[2021, 2023, 2019, 2022, 2020]],
  ])('order %j', (order) => {
    const w = new Map(order.map((y) => [y, y * 10]));
    const i = new Map(order.map((y) => [y, y]));
    const r = compute(w, i);
    expect([r?.first, r?.last]).toEqual([2019, 2023]);
  });
});

describe('sentence rounding', () => {
  it('chooses the word from the rounded figure', () => {
    const w = (change: number) => sentence({ first: 2019, last: 2022, change });
    expect(w(-0.036)).toContain('ganado un 0,0 %');
    expect(w(-0.036)).not.toContain('perdido');
    expect(w(-0.036)).not.toContain('-');
    expect(w(-0.06)).toContain('perdido un 0,1 %');
    expect(w(0)).toContain('ganado un 0,0 %');
    expect(w(0.04)).toContain('ganado un 0,0 %');
  });
  it('handles the extreme case end to end', () => {
    const r = compute(m({ 2019: 24000, 2022: 26400 }), m({ 2019: 100, 2022: 110.04 }));
    expect(sentence(r!)).toContain('ganado un 0,0 %');
  });
});

describe('figure', () => {
  const f = (change: number) => figure({ first: 2019, last: 2022, change });
  it('signs gains with + and the gain trend', () => {
    expect(f(1.9)).toEqual({ text: '+1,9 %', trend: 'gain' });
  });
  it('signs losses with U+2212 and the loss trend', () => {
    const r = f(-1.9);
    expect(r).toEqual({ text: '\u22121,9 %', trend: 'loss' });
    expect(r.text.charCodeAt(0)).toBe(0x2212);
    expect(r.text).not.toContain('-');
  });
  it('treats zero and values rounding to zero as gain', () => {
    expect(f(0)).toEqual({ text: '+0,0 %', trend: 'gain' });
    expect(f(-0.04)).toEqual({ text: '+0,0 %', trend: 'gain' });
    expect(f(-0.06)).toEqual({ text: '\u22120,1 %', trend: 'loss' });
  });
  it('uses the same number as the sentence', () => {
    for (const c of [1.95, -2.17, 5.98, 12.345]) {
      const r = { first: 2019, last: 2022, change: c };
      const n = figure(r).text.slice(1);
      expect(sentence(r)).toContain(`un ${n} de poder`);
    }
  });
});
