import { describe, expect, it } from 'vitest';
import { aniosComunes, celdasDe, grupoDe, piramideOf, porAnio, sexoDe } from './piramide.js';
import { poblacionFixtures, ETIQUETAS_PRUEBA } from '../tests/fake-poblacion.js';

const ft = { nombre: 'INE', url: 'https://www.ine.es/x' };
const serie = (Nombre: string, vals: Record<number, number>): { Nombre: string; Data: Array<{ Anyo: number; Valor: number; Fecha: string }> } => ({
  Nombre,
  Data: Object.entries(vals).map(([a, v]) => ({ Anyo: Number(a), Valor: v, Fecha: `${a}-01-01` })),
});

describe('grupoDe y sexoDe', () => {
  it('lee rangos de 5 años y el último grupo abierto', () => {
    expect(grupoDe('Total Nacional. Hombres. 0-4 años.')).toEqual({ inicio: 0, etiqueta: '0-4' });
    expect(grupoDe('X. De 85 a 89 años')).toEqual({ inicio: 85, etiqueta: '85-89' });
    expect(grupoDe('Total Nacional. Mujeres. De 0 a 4 años. ')).toEqual({ inicio: 0, etiqueta: '0-4' });
    expect(grupoDe('Total Nacional. Hombres. De 0 a 4 años. ')).toEqual({ inicio: 0, etiqueta: '0-4' });
    expect(grupoDe('De 5 a 9')).toEqual({ inicio: 5, etiqueta: '5-9' });
    expect(grupoDe('De 95a99 años')).toEqual({ inicio: 95, etiqueta: '95-99' });
    expect(grupoDe('100 y más años')).toEqual({ inicio: 100, etiqueta: '100+' });
    expect(grupoDe('X. 85 - 89 años')).toEqual({ inicio: 85, etiqueta: '85-89' });
    expect(grupoDe('X. 100 Y MAS años')).toEqual({ inicio: 100, etiqueta: '100+' });
    expect(grupoDe('X. 100 ymás')).toBeUndefined();
    expect(grupoDe('X. 100 años')).toBeUndefined();
    expect(grupoDe('X. 5 b 9 años')).toBeUndefined();
    expect(grupoDe('De 0 a 9 años')).toBeUndefined();
    expect(grupoDe('X. 100 y más años')).toEqual({ inicio: 100, etiqueta: '100+' });
    expect(grupoDe('X. 0-9 años')).toBeUndefined();
    expect(grupoDe('Todas las edades')).toBeUndefined();
    expect(grupoDe('X. 85  -  89 años')).toBeUndefined();
    expect(grupoDe('X. 85 b 89 años')).toBeUndefined();
    expect(grupoDe('100 y mas')).toEqual({ inicio: 100, etiqueta: '100+' });
    expect(grupoDe('De 5 A 9 años')).toEqual({ inicio: 5, etiqueta: '5-9' });
    expect(grupoDe('Edad 100')).toBeUndefined();
    expect(grupoDe('X. 5- años')).toBeUndefined();
    expect(grupoDe('X. 100 años y más')).toBeUndefined();
    expect(grupoDe('Año 2024. De 10 a 14 años')).toEqual({ inicio: 10, etiqueta: '10-14' });
    expect(grupoDe('X. 105-109')).toEqual({ inicio: 105, etiqueta: '105-109' });
  });
  it('lee el sexo', () => {
    expect(sexoDe('A. Hombres.')).toBe('hombres');
    expect(sexoDe('A. Mujeres.')).toBe('mujeres');
    expect(sexoDe('A. Total.')).toBeUndefined();
  });
});

describe('porAnio', () => {
  it('se queda con la observación más reciente de cada año y salta las no numéricas', () => {
    const m = porAnio([
      { Anyo: 2020, Valor: 1, Fecha: '2020-01-01' },
      { Anyo: 2020, Valor: 2, Fecha: '2020-07-01' },
      { Anyo: 2020, Valor: 0, Fecha: '2020-03-01' },
      { Anyo: 2021, Fecha: '2021-01-01' },
      { Valor: 3 },
      { Anyo: 2019, Valor: 5 },
    ]);
    expect([...m]).toEqual([[2020, 2], [2019, 5]]);
  });
});

describe('celdasDe y aniosComunes', () => {
  it('ignora series que no son sexo y grupo y calcula los años comunes', () => {
    const celdas = celdasDe([serie('Total. Hombres. 0-4 años', { 2020: 1, 2021: 2 }), serie('Total. Mujeres. 0-4 años', { 2021: 3, 2022: 4 }), serie('Total. Total. 0-4 años', { 2020: 1 }), { Data: [] }]);
    expect(celdas).toHaveLength(2);
    expect(aniosComunes(celdas)).toEqual([2021]);
    expect(aniosComunes([])).toEqual([]);
  });
  it('una serie sin observaciones da una celda sin años', () => {
    const [c] = celdasDe([{ Nombre: 'T. Hombres. 0-4 años' }]);
    expect(c).toEqual({ inicio: 0, etiqueta: '0-4', sexo: 'hombres', anios: new Map() });
  });
});

describe('piramideOf', () => {
  const dos = (a: number, b: number): ReturnType<typeof serie>[] => [
    serie('H. Hombres. 5-9 años', { 2002: a, 2024: b }),
    serie('H. Mujeres. 5-9 años', { 2002: a + 1, 2024: b + 1 }),
    serie('H. Hombres. 0-4 años', { 2002: 10, 2024: 20 }),
    serie('H. Mujeres. 0-4 años', { 2002: 11, 2024: 21 }),
  ];
  it('ordena los grupos de menor a mayor y da primer y último año', () => {
    const p = piramideOf(dos(30, 40), ft, '2026-01-02');
    expect(p.anios).toEqual([2002, 2024]);
    expect(p.grupos).toEqual([
      { grupo: '0-4', hombres: [10, 20], mujeres: [11, 21] },
      { grupo: '5-9', hombres: [30, 40], mujeres: [31, 41] },
    ]);
    expect(p).toMatchObject({ territorio: 'España', fuente: 'INE', fuente_url: ft.url, fecha_descarga: '2026-01-02' });
  });
  it('lanza si falta un grupo de un sexo o hay un solo año', () => {
    expect(() => piramideOf(dos(1, 2).slice(0, 3), ft, 'd')).toThrow('todos los grupos');
    expect(() => piramideOf([serie('H. Hombres. 0-4 años', { 2020: 1 }), serie('H. Mujeres. 0-4 años', { 2020: 1 })], ft, 'd')).toThrow('dos años');
    expect(() => piramideOf([], ft, 'd')).toThrow('dos años');
  });
  it('con el doble del MCP da 21 grupos', () => {
    const f = poblacionFixtures() as unknown as Array<{ results: Array<{ results: never[] }> }>;
    const p = piramideOf((f[4] as { results: Array<{ results: never[] }> }).results[0]?.results ?? [], ft, 'd');
    expect(p.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_PRUEBA);
    expect(p.anios).toEqual([2021, 2024]);
  });
});
