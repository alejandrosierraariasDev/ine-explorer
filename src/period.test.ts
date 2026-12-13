import { describe, expect, it } from 'vitest';
import { describePeriod, latest } from './period.js';

describe('latest', () => {
  it('picks the most recent Fecha regardless of order', () => {
    const a = { Fecha: '2025-09-01T00:00:00.000+02:00', Anyo: 2025 };
    const b = { Fecha: '2025-10-01T00:00:00.000+02:00', Anyo: 2025 };
    expect(latest([b, a])).toBe(b);
    expect(latest([a, b])).toBe(b);
  });
  it('ignores entries without date or year, and handles empty', () => {
    expect(latest([])).toBeUndefined();
    expect(latest([{ Anyo: 2025 }, { Fecha: '2025-01-01' }])).toBeUndefined();
  });
});

describe('describePeriod', () => {
  it('describes months', () => {
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'M10' } })).toEqual({ label: 'octubre 2025', iso: '2025-10' });
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'M01' } })).toEqual({ label: 'enero 2025', iso: '2025-01' });
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'M12' } })?.label).toBe('diciembre 2025');
  });
  it('describes quarters', () => {
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'T3' } })).toEqual({ label: 'tercer trimestre 2025', iso: '2025-T3' });
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'T1' } })?.label).toBe('primer trimestre 2025');
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'T2' } })?.label).toBe('segundo trimestre 2025');
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'T4' } })?.label).toBe('cuarto trimestre 2025');
  });
  it('falls back for other periods', () => {
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'M13' } })).toEqual({ label: 'M13 2025', iso: '2025' });
    expect(describePeriod({ Anyo: 2025 })).toEqual({ label: '2025', iso: '2025' });
    expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: 'M00' } })?.iso).toBe('2025');
    expect(describePeriod({})).toBeUndefined();
  });
});

describe('period strictness', () => {
  it('names all twelve months', () => {
    const names = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    names.forEach((n, i) => expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: `M${i + 1}` } })?.label).toBe(`${n} 2025`));
  });
  it('requires the whole name to match', () => {
    for (const n of ['XT3', 'T3x', 'XM10', 'M10x']) expect(describePeriod({ Anyo: 2025, Periodo: { Nombre: n } })?.iso).toBe('2025');
  });
  it('keeps the first of equal dates', () => {
    const a = { Fecha: '2025-10-01', Anyo: 2025, Valor: 1 };
    expect(latest([a, { ...a, Valor: 2 }])).toBe(a);
  });
});
