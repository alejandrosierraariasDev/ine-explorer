import { describe, expect, it } from 'vitest';
import { periodOf } from './period.js';

type Rec = Record<string, unknown>;
const label = (r: Rec): string | undefined => periodOf(r)?.label;

describe('periodOf', () => {
  it.each([
    [{ Anyo: 2025, FK_Periodo: 1 }, 'enero de 2025', 1],
    [{ Anyo: 2025, FK_Periodo: 2 }, 'febrero de 2025', 2],
    [{ Anyo: 2025, FK_Periodo: 3 }, 'marzo de 2025', 3],
    [{ Anyo: 2025, FK_Periodo: 4 }, 'abril de 2025', 4],
    [{ Anyo: 2025, FK_Periodo: 5 }, 'mayo de 2025', 5],
    [{ Anyo: 2025, FK_Periodo: 6 }, 'junio de 2025', 6],
    [{ Anyo: 2025, FK_Periodo: 7 }, 'julio de 2025', 7],
    [{ Anyo: 2025, FK_Periodo: 8 }, 'agosto de 2025', 8],
    [{ Anyo: 2025, FK_Periodo: 9 }, 'septiembre de 2025', 9],
    [{ Anyo: 2025, FK_Periodo: 11 }, 'noviembre de 2025', 11],
    [{ anyo: 2025 }, '2025', 13],
    [{ year: 2025 }, '2025', 13],
    [{ Year: 2025 }, '2025', 13],
    [{ Año: 2025 }, '2025', 13],
    [{ año: 2025 }, '2025', 13],
    [{ periodo: 2025 }, '2025', 13],
    [{ Periodo: 2025 }, '2025', 13],
    [{ Periodo: ' 2025M10 ' }, 'octubre de 2025', 10],
    [{ Fecha: 1e9 }, 'enero de 1970', 1],
    [{ Anyo: ' 2025 ' }, '2025', 13],
    [{ Anyo: 2025, FK_Periodo: 10 }, 'octubre de 2025', 10],
    [{ Anyo: 2025, FK_Periodo: 12 }, 'diciembre de 2025', 12],
    [{ Anyo: 2025, FK_Periodo: 19 }, 'primer trimestre de 2025', 3],
    [{ Anyo: 2025, FK_Periodo: 20 }, 'segundo trimestre de 2025', 6],
    [{ Anyo: 2025, FK_Periodo: 21 }, 'tercer trimestre de 2025', 9],
    [{ Anyo: 2025, FK_Periodo: 22 }, 'cuarto trimestre de 2025', 12],
    [{ Anyo: 2025, FK_Periodo: 28 }, '2025', 13],
    [{ Anyo: 2025, FK_Periodo: '10' }, 'octubre de 2025', 10],
    [{ Periodo: '2025M10' }, 'octubre de 2025', 10],
    [{ Periodo: '2025m1' }, 'enero de 2025', 1],
    [{ Periodo: '2025T3' }, 'tercer trimestre de 2025', 9],
    [{ periodo: 'T4 2024' }, 'cuarto trimestre de 2024', 12],
    [{ periodo: 'T4   2024' }, 'cuarto trimestre de 2024', 12],
    [{ Fecha: '2025-10-01T00:00:00+02:00' }, 'octubre de 2025', 10],
    [{ fecha: '2025-01-01' }, 'enero de 2025', 1],
    [{ Fecha: Date.UTC(2025, 8, 30, 22) }, 'octubre de 2025', 10],
    [{ Fecha: Date.UTC(2025, 9, 1) }, 'octubre de 2025', 10],
    [{ Anyo: 2025 }, '2025', 13],
    [{ Anyo: '2024', Valor: 1 }, '2024', 13],
    [{ Anyo: 2025, FK_Periodo: 13 }, '2025', 13],
    [{ Anyo: 2025, FK_Periodo: 23 }, '2025', 13],
    [{ Anyo: 2025, FK_Periodo: 0 }, '2025', 13],
    [{ Anyo: 2025, FK_Periodo: 18 }, '2025', 13],
    [{ Anyo: 2025, FK_Periodo: 1.5 }, '2025', 13],
  ])('%j → %s', (rec: Rec, expected: string, rank: number) => {
    expect(label(rec)).toBe(expected);
    expect(periodOf(rec)?.rank).toBe(rank);
    expect(periodOf(rec)?.year).toBe(Number(expected.slice(-4)));
  });
  it.each([
    [{}],
    [{ Valor: 1 }],
    [{ Periodo: '2025M13' }],
    [{ Periodo: '2025M0' }],
    [{ Periodo: '2025T5' }],
    [{ Periodo: '2025T0' }],
    [{ Periodo: 'T5 2025' }],
    [{ Periodo: 'hola' }],
    [{ Fecha: '2025-13-01' }],
    [{ Fecha: 5 }],
    [{ Fecha: Number.NaN }],
    [{ Fecha: 1e18 }],
    [{ Anyo: '' }],
    [{ Anyo: '  ' }],
    [{ Periodo: 'a2025M10' }],
    [{ Periodo: '2025M10a' }],
    [{ Periodo: '2025M101' }],
    [{ Periodo: 'a2025T3' }],
    [{ Periodo: '2025T3a' }],
    [{ Periodo: '2025T33' }],
    [{ Periodo: 'aT3 2025' }],
    [{ Periodo: 'T3 2025a' }],
    [{ Periodo: 'T32025' }],
    [{ Fecha: 'a2025-10-01' }],
    [{ Fecha: '2025-10-1' }],
    [{ Anyo: 'x' }],
    [{ Anyo: Number.POSITIVE_INFINITY }],
    [{ FK_Periodo: 10 }],
  ])('invalid %j → undefined', (rec: Rec) => {
    expect(periodOf(rec)).toBeUndefined();
  });
  it('prefers the coded period over text', () => {
    expect(label({ Anyo: 2025, FK_Periodo: 3, Periodo: '2025M10' })).toBe('marzo de 2025');
  });
  it('falls back to text when the code is not valid', () => {
    expect(label({ Anyo: 2025, FK_Periodo: 99, Periodo: '2025M10' })).toBe('octubre de 2025');
  });
});
