import { describe, expect, it } from 'vitest';
import { claveDe, celdasDe, edadDe, extremos, piramideOf, porAnio, sexoDe, tope, valorGrupo } from './piramide.js';
import { ANIOS_GRABADOS, ETIQUETAS_GRABADAS, poblacionFixtures } from '../tests/fake-poblacion.js';

const ft = { nombre: 'INE', url: 'https://www.ine.es/x' };
type S = { Nombre: string; Data: Array<{ Anyo: number; Valor: number; Fecha: string }> };
const serie = (Nombre: string, vals: Record<number, number>): S => ({
  Nombre,
  Data: Object.entries(vals).map(([a, v]) => ({ Anyo: Number(a), Valor: v, Fecha: `${a}-01-01` })),
});

/** Series de edades simples 0..(tope-1) y el grupo abierto «tope y más años» de los dos sexos, con valor = edad + base. */
function simples(tope: number, anios: number[], base = (sexo: number, anio: number): number => sexo * 1000 + anio): S[] {
  return ['Hombres', 'Mujeres'].flatMap((sexo, s) => [
    ...Array.from({ length: tope }, (_, edad) => serie(`Total Nacional. ${String(edad)} ${edad === 1 ? 'año' : 'años'}. ${sexo}. Población.`, Object.fromEntries(anios.map((a) => [a, edad + base(s, a)])))),
    serie(`Total Nacional. ${String(tope)} y más años. ${sexo}.`, Object.fromEntries(anios.map((a) => [a, 7 + base(s, a)]))),
  ]);
}

describe('edadDe y sexoDe', () => {
  it('lee edades simples, rangos y grupos abiertos', () => {
    expect(edadDe('Total Nacional. 0 años. Hombres.')).toEqual({ inicio: 0, fin: 0 });
    expect(edadDe('Total Nacional. 1 año. Hombres.')).toEqual({ inicio: 1, fin: 1 });
    expect(edadDe('Total Nacional. 104 años. Mujeres.')).toEqual({ inicio: 104, fin: 104 });
    expect(edadDe('Total Nacional. 85 y más años. Hombres.')).toEqual({ inicio: 85, fin: undefined });
    expect(edadDe('Hombres. 100 y más años. Total Nacional.')).toEqual({ inicio: 100, fin: undefined });
    expect(edadDe('X. 100 Y MAS años')).toEqual({ inicio: 100, fin: undefined });
    expect(edadDe('X. 100 años y más')).toEqual({ inicio: 100, fin: undefined });
    expect(edadDe('X. 100 año y más')).toEqual({ inicio: 100, fin: undefined });
    expect(edadDe('X. 100 y másx')).toBeUndefined();
    expect(edadDe('X. 100 menos y más')).toBeUndefined();
    expect(edadDe('X. 100 años y más gente')).toEqual({ inicio: 100, fin: undefined });
    expect(edadDe('X. 100 y mas años')).toEqual({ inicio: 100, fin: undefined });
    expect(edadDe('X. 100 y menos')).toBeUndefined();
    expect(edadDe('Total Nacional. Mujeres. De 0 a 4 años. ')).toEqual({ inicio: 0, fin: 4 });
    expect(edadDe('X. 5-9 años')).toEqual({ inicio: 5, fin: 9 });
    expect(edadDe('X. 5 - 9 años')).toEqual({ inicio: 5, fin: 9 });
    expect(edadDe('X. 10 A 14')).toEqual({ inicio: 10, fin: 14 });
    expect(edadDe('Todas las edades')).toBeUndefined();
    expect(edadDe('Total Nacional. Hombres.')).toBeUndefined();
    expect(edadDe('Edad 100')).toBeUndefined();
    expect(edadDe('X. 100 ymás')).toBeUndefined();
    expect(edadDe('X. 85 y mas')).toEqual({ inicio: 85, fin: undefined });
    expect(edadDe('X. 85 y menos')).toBeUndefined();
    expect(edadDe('X. 85 y')).toBeUndefined();
    expect(edadDe('X. 85 o más')).toBeUndefined();
    expect(edadDe('X. 5 a b')).toBeUndefined();
    expect(edadDe('X. 5 a')).toBeUndefined();
    expect(edadDe('X. 5 b 9')).toBeUndefined();
    expect(edadDe('X. 5 meses')).toBeUndefined();
    expect(edadDe('X. 85')).toBeUndefined();
    expect(edadDe('X. 8a5 años')).toBeUndefined();
    expect(edadDe('X. a5 años')).toBeUndefined();
    expect(edadDe('X. 5a años')).toBeUndefined();
    expect(edadDe('X. de de 5 años')).toBeUndefined();
    expect(edadDe('X.   7   años  ')).toEqual({ inicio: 7, fin: 7 });
    expect(edadDe('Hombres. 3 años')).toEqual({ inicio: 3, fin: 3 });
  });
  it('lee el sexo', () => {
    expect(sexoDe('A. Hombres.')).toBe('hombres');
    expect(sexoDe('A. HOMBRES.')).toBe('hombres');
    expect(sexoDe('A. Mujeres.')).toBe('mujeres');
    expect(sexoDe('A. MUJERES.')).toBe('mujeres');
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
      { Anyo: 2019, Valor: 6 },
    ]);
    expect([...m]).toEqual([[2020, 2], [2019, 5]]);
  });
});

describe('celdasDe', () => {
  it('guarda cada sexo y edad por su clave, junta las series repetidas y salta las demás', () => {
    const c = celdasDe([
      serie('T. 0 años. Hombres.', { 1971: 1 }),
      serie('T. 0 años. Hombres.', { 2026: 2 }),
      serie('T. 0 años. Total.', { 2026: 9 }),
      serie('T. Todas las edades. Mujeres.', { 2026: 9 }),
      serie('T. 85 y más años. Mujeres.', { 2026: 3 }),
      { Nombre: 'T. 5 años. Mujeres.' },
      { Data: [] },
    ]);
    expect([...c.keys()]).toEqual(['hombres|0|0', 'mujeres|85|+', 'mujeres|5|5']);
    expect([...(c.get('hombres|0|0') ?? [])]).toEqual([[1971, 1], [2026, 2]]);
    expect(c.get('mujeres|5|5')?.size).toBe(0);
    expect(claveDe('mujeres', 5, 9)).toBe('mujeres|5|9');
  });
});

describe('extremos y tope', () => {
  it('da el primer y el último año; lanza con uno solo o ninguno', () => {
    expect(extremos(celdasDe([serie('0 años. Hombres', { 2026: 1, 1990: 1 }), serie('0 años. Mujeres', { 1971: 1 })]))).toEqual([1971, 2026]);
    expect(() => extremos(celdasDe([serie('0 años. Hombres', { 2020: 1 })]))).toThrow('dos años');
    expect(() => extremos(new Map())).toThrow('dos años');
  });
  it('el último grupo es el abierto más alto de los dos sexos en los dos años, múltiplo de 5', () => {
    const c = celdasDe([
      ...['Hombres', 'Mujeres'].map((s) => serie(`85 y más años. ${s}`, { 1971: 1, 2026: 2 })),
      ...['Hombres', 'Mujeres'].map((s) => serie(`100 y más años. ${s}`, { 2026: 2 })),
      ...['Hombres', 'Mujeres'].map((s) => serie(`92 y más años. ${s}`, { 1971: 1, 2026: 2 })),
      serie('90 y más años. Hombres', { 1971: 1, 2026: 2 }),
      serie('95 y más años. Hombres', { 1971: 1, 2026: 2 }),
      serie('95 y más años. Mujeres', { 1971: 1 }),
    ]);
    expect(tope(c, [1971, 2026])).toBe(85);
    expect(tope(c, [2026])).toBe(100);
    expect(() => tope(new Map(), [1971, 2026])).toThrow('último grupo');
  });
});

describe('valorGrupo', () => {
  const c = celdasDe([...simples(10, [2000]), serie('De 5 a 9 años. Hombres', { 2000: 999 })]);
  it('suma las cinco edades simples o usa el grupo si el INE lo publica', () => {
    expect(valorGrupo(c, 'hombres', 0, 2000)).toBe(0 + 1 + 2 + 3 + 4 + 5 * 2000);
    expect(valorGrupo(c, 'mujeres', 5, 2000)).toBe(5 + 6 + 7 + 8 + 9 + 5 * 3000);
    expect(valorGrupo(c, 'hombres', 5, 2000)).toBe(999);
  });
  it('lanza si falta una edad del grupo', () => {
    expect(() => valorGrupo(c, 'mujeres', 5, 2001)).toThrow('todos los grupos');
    expect(() => valorGrupo(c, 'mujeres', 10, 2000)).toThrow('todos los grupos');
  });
  it('lo que lanza es un Error con el mensaje exacto', () => {
    let error: unknown;
    try {
      valorGrupo(c, 'mujeres', 10, 2000);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe('La tabla de población no trae todos los grupos de edad de los dos sexos');
  });
});

describe('piramideOf', () => {
  it('agrupa de 5 en 5 hasta el grupo abierto y da primer y último año', () => {
    const p = piramideOf(simples(10, [2002, 2024]), ft, '2026-01-02');
    expect(p).toEqual({
      territorio: 'España',
      unidad: 'personas',
      fuente: 'INE',
      fuente_url: ft.url,
      fecha_descarga: '2026-01-02',
      anios: [2002, 2024],
      anios_disponibles: [2002, 2024],
      grupos: [
        { grupo: '0-4', hombres: [10 + 5 * 2002, 10 + 5 * 2024], mujeres: [10 + 5 * 3002, 10 + 5 * 3024] },
        { grupo: '5-9', hombres: [35 + 5 * 2002, 35 + 5 * 2024], mujeres: [35 + 5 * 3002, 35 + 5 * 3024] },
        { grupo: '10+', hombres: [7 + 2002, 7 + 2024], mujeres: [7 + 3002, 7 + 3024] },
      ],
    });
  });
  it('lanza si falta una edad de un sexo o hay un solo año', () => {
    const series = simples(10, [2002, 2024]).filter((s) => s.Nombre !== 'Total Nacional. 3 años. Mujeres. Población.');
    expect(() => piramideOf(series, ft, 'd')).toThrow('todos los grupos');
    expect(() => piramideOf(simples(5, [2020]), ft, 'd')).toThrow('dos años');
    expect(() => piramideOf([], ft, 'd')).toThrow('dos años');
  });
  it('con las respuestas grabadas del INE da 1971 y 2026 y 18 grupos, de 0-4 a 85+', () => {
    const f = poblacionFixtures() as unknown as Array<{ results: Array<{ results: never[] }> }>;
    const p = piramideOf(f[4]?.results.flatMap((r) => r.results) ?? [], ft, 'd');
    expect(p.anios).toEqual(ANIOS_GRABADOS);
    expect(p.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_GRABADAS);
    expect(p.grupos[0]).toEqual({ grupo: '0-4', hombres: [1648510, 869208], mujeres: [1565671, 821205] });
    expect(p.grupos[17]).toEqual({ grupo: '85+', hombres: [61628, 554888], mujeres: [126724, 1070251] });
  });
});
