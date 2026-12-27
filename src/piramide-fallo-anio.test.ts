import { describe, expect, it } from 'vitest';
import { aniosObservados, piramideOf, type Serie } from './piramide.js';

// FACT-79: un año cuyos valores llegan vacíos sigue entre los disponibles (el selector lo ofrece) y pedirlo falla.
const obs = (Anyo: unknown, Valor: unknown): { Anyo: number; Valor: number; Fecha: string } => ({ Anyo, Valor, Fecha: `${String(Anyo)}-01-01` }) as unknown as { Anyo: number; Valor: number; Fecha: string };
const serie = (nombre: string, data: Array<{ Anyo: number; Valor: number }>): Serie => ({ Nombre: nombre, Data: data });
const GRUPOS = ['De 0 a 4 años', '5 y más años'];
const series = (nulo: number): Serie[] =>
  ['Hombres', 'Mujeres'].flatMap((sexo, s) => GRUPOS.map((g, i) => serie(`${sexo}. ${g}.`, [2010, nulo, 2020].map((a) => obs(a, a === nulo ? null : 100 * (i + 1) + s + a - 2000)))));

describe('aniosObservados', () => {
  it('incluye los años con valor vacío, ordenados y sin repetir', () => {
    expect(aniosObservados(series(2015))).toEqual([2010, 2015, 2020]);
  });
  it('solo de series con sexo y edad, y solo años numéricos', () => {
    const otras = [serie('Total. Hombres.', [obs(1990, 1)]), serie('De 0 a 4 años. Ambos sexos.', [obs(1991, 1)]), serie('Hombres. De 0 a 4 años.', [obs('2001', 1), obs(2003, 1), obs(2002, 1)]), { Nombre: 'Mujeres. De 0 a 4 años.' }];
    expect(aniosObservados(otras)).toEqual([2002, 2003]);
  });
});

describe('piramideOf con un año vacío', () => {
  const fuente = { nombre: 'INE', url: 'https://www.ine.es/t' };
  it('por defecto: primer y último año con datos, y el vacío entre los disponibles', () => {
    const p = piramideOf(series(2015), fuente, '2026-01-02');
    expect(p.anios).toEqual([2010, 2020]);
    expect(p.anios_disponibles).toEqual([2010, 2015, 2020]);
    expect(p.grupos).toEqual([
      { grupo: '0-4', hombres: [110, 120], mujeres: [111, 121] },
      { grupo: '5+', hombres: [210, 220], mujeres: [211, 221] },
    ]);
  });
  it('pedir el año vacío lanza (no se inventan cifras)', () => {
    expect(() => piramideOf(series(2015), fuente, '2026-01-02', { anios: [2015, 2020] })).toThrow('último grupo');
  });
});
