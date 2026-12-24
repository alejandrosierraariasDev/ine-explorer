import { describe, expect, it } from 'vitest';
import { datosOf, ocupadosOf, porSector, quarterOf, SECTORES, tableUrl, type SectorId } from './ocupados.js';
import type { Obs } from './points.js';

const obs = (anyo: number, q: number, valor: number): Obs => ({ Anyo: anyo, Valor: valor, Periodo: { Codigo: ['I', 'II', 'III', 'IV'][q - 1] as string, Nombre: `T${q}` } });
const todos = (data: Obs[]): Map<SectorId, Obs[]> => new Map(SECTORES.map((s) => [s.id, data]));

describe('quarterOf', () => {
  it('lee el trimestre del nombre «T1»…«T4»', () => {
    expect([1, 2, 3, 4].map((q) => quarterOf(obs(2026, q, 1)))).toEqual([1, 2, 3, 4]);
  });
  it('si el nombre no sirve, usa el código romano', () => {
    expect(quarterOf({ Periodo: { Codigo: 'III', Nombre: 'otro' } })).toBe(3);
    expect(quarterOf({ Periodo: { Codigo: 'IV' } })).toBe(4);
  });
  it('sin trimestre reconocible no hay trimestre', () => {
    expect(quarterOf({ Periodo: { Codigo: '10', Nombre: 'M10' } })).toBeUndefined();
    expect(quarterOf({})).toBeUndefined();
    expect(quarterOf({ Periodo: { Nombre: 'T5' } })).toBeUndefined();
    expect(quarterOf({ Periodo: { Nombre: 'xT1' } })).toBeUndefined();
    expect(quarterOf({ Periodo: { Nombre: 'T1x', Codigo: 'III' } })).toBe(3);
  });
});

describe('porSector', () => {
  it('asigna cada serie a su sector por el nombre y se queda con la primera de cada una', () => {
    const a = [obs(2026, 1, 1)];
    const b = [obs(2026, 1, 2)];
    const m = porSector([
      { Nombre: 'Total. Agricultura. Dato base', Data: a },
      { Nombre: 'Total. AGRICULTURA otra', Data: b },
      { Nombre: 'Construcción', Data: b },
      { Nombre: 'Total Nacional', Data: a },
      { Nombre: 'Industria' },
      { Nombre: 'Servicios', Data: a },
    ]);
    expect(m.get('agricultura')).toBe(a);
    expect(m.get('construccion')).toBe(b);
    expect(m.get('industria')).toEqual([]);
    expect(m.get('servicios')).toBe(a);
    expect(m.size).toBe(4);
  });
});

describe('datosOf', () => {
  it('une los 4 sectores por trimestre, del más antiguo al más reciente', () => {
    const series = new Map<SectorId, Obs[]>([
      ['agricultura', [obs(2026, 2, 1), obs(2025, 4, 2)]],
      ['industria', [obs(2026, 2, 3), obs(2025, 4, 4)]],
      ['construccion', [obs(2026, 2, 5), obs(2025, 4, 6)]],
      ['servicios', [obs(2026, 2, 7), obs(2025, 4, 8)]],
    ]);
    expect(datosOf(series)).toEqual([
      { periodo: '2025-T4', agricultura: 2, industria: 4, construccion: 6, servicios: 8 },
      { periodo: '2026-T2', agricultura: 1, industria: 3, construccion: 5, servicios: 7 },
    ]);
  });
  it('solo conserva los trimestres que tienen los 4 sectores', () => {
    const series = todos([obs(2026, 1, 1)]);
    series.set('servicios', [obs(2026, 1, 1), obs(2026, 2, 9)]);
    series.set('agricultura', [obs(2026, 2, 9), obs(2026, 1, 1)]);
    expect(datosOf(series).map((d) => d.periodo)).toEqual(['2026-T1']);
  });
  it('ignora observaciones sin año, sin valor numérico o sin trimestre', () => {
    const malas: Obs[] = [{ Valor: 1, Periodo: { Nombre: 'T1' } }, { Anyo: 2026, Periodo: { Nombre: 'T1' } }, { Anyo: 2026, Valor: Number.NaN, Periodo: { Nombre: 'T1' } }, { Anyo: 2026, Valor: 1 }];
    expect(() => datosOf(todos(malas))).toThrow('4 sectores');
  });
  it('lanza si falta un sector o no hay ningún trimestre en común', () => {
    const series = todos([obs(2026, 1, 1)]);
    series.delete('servicios');
    expect(() => datosOf(series)).toThrow('4 sectores');
    expect(() => datosOf(new Map())).toThrow('4 sectores');
  });
});

describe('ocupadosOf', () => {
  it('añade fuente, unidad, día de descarga y primer y último trimestre', () => {
    const datos = [
      { periodo: '2025-T4', agricultura: 1, industria: 2, construccion: 3, servicios: 4 },
      { periodo: '2026-T1', agricultura: 1, industria: 2, construccion: 3, servicios: 4 },
    ];
    expect(ocupadosOf(datos, tableUrl(4128), '2026-12-18')).toEqual({
      indicador: 'Ocupados por sector económico. Valores absolutos',
      territorio: 'España',
      unidad: 'miles de personas',
      fuente: 'INE – Encuesta de Población Activa (EPA) (https://www.ine.es/jaxiT3/Tabla.htm?t=4128)',
      fuente_url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=4128',
      fecha_descarga: '2026-12-18',
      desde: '2025-T4',
      hasta: '2026-T1',
      datos,
    });
  });
  it('sin datos, los límites quedan vacíos', () => {
    expect(ocupadosOf([], 'u', 'f')).toMatchObject({ desde: '', hasta: '', datos: [] });
  });
});
