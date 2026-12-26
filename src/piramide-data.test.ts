import { describe, expect, it } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { ETIQUETAS_GRABADAS, ETIQUETAS_QUINQUENALES, poblacionFixtures, quinquenalFixtures, valorQuinquenal } from '../tests/fake-poblacion.js';
import { choose, downloadPiramide, entradasDe, esNacional, esNacionalSexoEdad, esQuinquenal, extra, fetchPiramide, fuenteDe, peticionesDatos, peticionesDe, pickOperation, pickTable, tvOf, type DataResp, type TablaPoblacion } from './piramide-data.js';
import { connect } from './session.js';
import type { GroupsResp, Value, ValuesResp } from './steps.js';

const table = (Id: number, Nombre: string, Codigo = 'NAC_SDET', Anyo_Periodo_ini = '1971'): TablaPoblacion => ({ Id, Nombre, FK_Periodicidad: 3, Codigo, Anyo_Periodo_ini });
const value = (Id: number, Nombre: string): Value => ({ Id, Nombre, FK_Variable: 9 });

describe('pickOperation', () => {
  it('prefiere la continua de población y si no cualquiera de población o padrón', () => {
    expect(pickOperation([{ Id: 1, Nombre: 'Padrón' }, { Id: 2, Nombre: 'Estadística Continua de Población' }])?.Id).toBe(2);
    expect(pickOperation([{ Id: 1, Nombre: 'IPC' }, { Id: 3, Nombre: 'Otra población' }])?.Id).toBe(3);
    expect(pickOperation([{ Id: 1, Nombre: 'IPC' }])).toBeUndefined();
  });
});

describe('pickTable', () => {
  it('elige la nacional solo por sexo y edad con la serie más larga', () => {
    const t = [
      table(1, 'Población residente por fecha, sexo y edad (desde 1971)', 'CCAA_SDET'),
      table(2, 'Población residente por fecha, sexo, grupo de edad y nacionalidad'),
      table(3, 'Población residente por fecha, sexo y edad', 'NAC_SDET', '2002'),
      table(4, 'Población residente por fecha, sexo y edad (desde 1971)'),
      table(5, 'Población residente por fecha, sexo y edad'),
    ];
    expect(pickTable(t)?.Id).toBe(4);
    expect(pickTable(t.slice(0, 3))?.Id).toBe(3);
    expect(pickTable([{ Id: 6, Nombre: 'Población por sexo y grupo de edad', FK_Periodicidad: 3, Codigo: 'NAC' }, table(7, 'Población por sexo y edad', 'NAC', '1990')])?.Id).toBe(7);
    expect(pickTable([{ Id: 6, Nombre: 'Población por sexo y grupo quinquenal de edad', FK_Periodicidad: 3, Codigo: 'NAC' }])?.Id).toBe(6);
    expect(pickTable(t.slice(0, 2))).toBeUndefined();
  });
  it('prefiere la que publica los grupos quinquenales, aunque empiece más tarde, y entre ellas la más larga', () => {
    const q = (Id: number, anio: string): TablaPoblacion => table(Id, 'Población residente por fecha, sexo y grupo quinquenal de edad. Total nacional', 'ECP_SEXO_EDADQ', anio);
    expect(pickTable([table(1, 'Población por sexo y edad', 'NAC', '1971'), q(2, '2002')])?.Id).toBe(2);
    expect(pickTable([q(2, '2002'), table(1, 'Población por sexo y edad', 'NAC', '1971')])?.Id).toBe(2);
    expect(pickTable([q(2, '2002'), q(3, '1998'), q(4, '2010')])?.Id).toBe(3);
    expect(esQuinquenal(q(2, '2002'))).toBe(true);
    expect(esQuinquenal(table(1, 'Población por sexo y grupo de edad'))).toBe(false);
  });
  it('esNacional: código NAC… o «nacional» en el nombre (no «nacionalidad»)', () => {
    expect(esNacional(table(1, 'Población. Total nacional', 'ECP_SEXO_EDADQ'))).toBe(true);
    expect(esNacional(table(1, 'Población nacional por sexo', 'X'))).toBe(true);
    expect(esNacional(table(1, 'Población por nacionalidad', 'X'))).toBe(false);
    expect(esNacional(table(1, 'Población internacional', 'X'))).toBe(false);
    expect(esNacional(table(1, 'Población', 'NAC_SDET'))).toBe(true);
    expect(esNacional(table(1, 'Población', 'PROV_SDET'))).toBe(false);
    expect(esNacionalSexoEdad(table(1, 'Población residente por fecha, sexo y grupo quinquenal de edad. Total nacional', 'ECP_SEXO_EDADQ'))).toBe(true);
    expect(esNacionalSexoEdad(table(1, 'Población residente por fecha, sexo y grupo quinquenal de edad', 'ECP_SEXO_EDADQ'))).toBe(false);
  });
  it('esNacionalSexoEdad: nombre «sexo y (grupo de) edad», sin otras dimensiones, y código nacional', () => {
    expect(esNacionalSexoEdad(table(1, 'Población por sexo y grupo de edad'))).toBe(true);
    expect(esNacionalSexoEdad(table(1, 'Población por SEXO Y EDAD'))).toBe(true);
    expect(esNacionalSexoEdad(table(1, 'Población por sexo y grandes grupos de edad'))).toBe(false);
    expect(esNacionalSexoEdad(table(1, 'Población en islas por fecha, sexo y grupo de edad'))).toBe(false);
    expect(esNacionalSexoEdad(table(1, 'Población por sexo y edad', 'PROV_SDET'))).toBe(false);
    expect(esNacionalSexoEdad(table(1, 'Población por sexo y edad', 'nac'))).toBe(true);
    expect(esNacionalSexoEdad(table(1, 'Población por sexo y edad', 'PROVNAC'))).toBe(false);
    expect(esNacionalSexoEdad(table(1, 'Población por comunidad, sexo y edad'))).toBe(false);
    expect(esNacionalSexoEdad({ Id: 1, Nombre: 'Población por sexo y edad', FK_Periodicidad: 3 })).toBe(false);
  });
});

describe('peticionesDatos', () => {
  it('pide el último periodo y el primer año de la tabla', () => {
    expect(peticionesDatos(table(56934, 'x', 'NAC', '1971'), ['18:452'])).toEqual([
      { table_id: '56934', tv: ['18:452'], nult: 1 },
      { table_id: '56934', tv: ['18:452'], date: '19710101:19711231' },
    ]);
  });
  it('si la tabla no dice bien su primer año pide toda la serie', () => {
    const toda = [{ table_id: '1', tv: [], nult: 1 }, { table_id: '1', tv: [], date: '19000101:' }];
    expect(peticionesDatos({ Id: 1, Nombre: 'x', FK_Periodicidad: 3 }, [])).toEqual(toda);
    expect(peticionesDatos(table(1, 'x', 'NAC', '71'), [])).toEqual(toda);
    expect(peticionesDatos(table(1, 'x', 'NAC', '19711'), [])).toEqual(toda);
    expect(peticionesDatos(table(1, 'x', 'NAC', 'a1971'), [])).toEqual(toda);
  });
});

describe('choose', () => {
  it('sexo: solo hombres y mujeres; edad: solo grupos; resto: un total', () => {
    expect(choose('Sexo', [value(1, 'Hombres'), value(2, 'Total'), value(3, 'Mujeres')]).map((v) => v.Id)).toEqual([1, 3]);
    expect(choose('Edad', [value(1, 'Todas las edades'), value(2, '0-4 años')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Edad simple', [value(1, 'Todas las edades'), value(2, '0 años'), value(3, '1 año'), value(4, '85 y más años')]).map((v) => v.Id)).toEqual([2, 3, 4]);
    expect(choose('Territorio', [value(1, 'Madrid'), value(2, 'Total Nacional')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Territorio', [value(1, 'Variación'), value(2, 'Madrid')]).map((v) => v.Id)).toEqual([2]);
    expect(choose('Territorio', [value(1, 'Variación')])).toEqual([]);
  });
});

describe('tvOf', () => {
  const groups: GroupsResp = { results_by_table: [{ table_id: '5', selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Edad' }] }] };
  const values = (sexo: Value[], edad: Value[]): ValuesResp => ({ results: [{ table_id: '5', group_id: '1', selected_values: sexo }, { table_id: '5', group_id: '2', selected_values: edad }, { table_id: '9', group_id: '2', selected_values: [] }] });
  const hm = [value(1, 'Hombres'), value(2, 'Mujeres')];
  it('construye FK:Id con los objetos del paso 4', () => {
    expect(tvOf(groups, values(hm, [value(3, '0 años')]), '5')).toEqual(['9:1', '9:2', '9:3']);
  });
  it('lanza si falta hombres, mujeres o los grupos', () => {
    expect(() => tvOf(groups, values(hm.slice(1), [value(3, '0-4 años')]), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(hm.slice(0, 1), [value(3, '0-4 años')]), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(hm, []), '5')).toThrow('sexo y grupos');
    expect(() => tvOf(groups, values(hm, []), '7')).toThrow('sexo y grupos');
  });
});

describe('descarga completa contra las respuestas grabadas del MCP', () => {
  it('hace los 5 pasos en una sesión y devuelve primer y último año', async () => {
    const fake = fakeMcp(poblacionFixtures);
    const p = await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }), new Date('2026-12-25T10:00:00Z'));
    expect(p.anios).toEqual([1971, 2026]);
    expect(p.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_GRABADAS);
    expect(p.grupos[1]).toEqual({ grupo: '5-9', hombres: [1656530, 1066735], mujeres: [1580364, 1011039] });
    expect(p.fuente).toBe('INE – Población residente por fecha, sexo y edad (desde 1971)');
    expect(p.fuente_url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
    expect(p.fecha_descarga).toBe('2026-12-25');
    expect(extra()).toEqual({ top_n: 300 });
  });
  it('pide al MCP la tabla elegida, todas sus edades y sexos y los dos periodos', async () => {
    const fake = fakeMcp(poblacionFixtures);
    await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }));
    const datos = fake.args[4]?.requests as Array<{ tv: string[]; nult?: number; date?: string; table_id: string }>;
    expect(fake.calls[4]).toBe('ine_select_multiple_table_data');
    expect(fake.args[1]).toEqual({ operations: [{ operation_id: '450', queries: ['sexo y edad', 'grupo quinquenal de edad', 'sexo', 'edad'] }], top_n: 500 });
    expect(fake.args[2]).toEqual({ requests: [{ table_id: '56934' }] });
    expect(datos.map((r) => [r.table_id, r.nult, r.date])).toEqual([['56934', 1, undefined], ['56934', undefined, '19710101:19711231']]);
    expect(datos[0]?.tv).toContain('18:452');
    expect(datos[0]?.tv).toContain('18:453');
    expect(datos[0]?.tv).not.toContain('18:451');
    expect(datos[0]?.tv).toContain('357:15100');
    expect(datos[0]?.tv).not.toContain('356:15668');
  });
  it('con la tabla quinquenal nacional del INE: sus 21 grupos (0-4 … 100+) y su primer y último año', async () => {
    const fake = fakeMcp(quinquenalFixtures);
    const p = await fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }), new Date('2026-12-25T10:00:00Z'));
    expect(fake.args[2]).toEqual({ requests: [{ table_id: '31304' }] });
    expect(p.anios).toEqual([2002, 2025]);
    expect(p.grupos.map((g) => g.grupo)).toEqual(ETIQUETAS_QUINQUENALES);
    expect(p.grupos[20]).toEqual({ grupo: '100+', hombres: [valorQuinquenal(20, 0, 2002), valorQuinquenal(20, 0, 2025)], mujeres: [valorQuinquenal(20, 1, 2002), valorQuinquenal(20, 1, 2025)] });
    expect(p.grupos[3]).toEqual({ grupo: '15-19', hombres: [valorQuinquenal(3, 0, 2002), valorQuinquenal(3, 0, 2025)], mujeres: [valorQuinquenal(3, 1, 2002), valorQuinquenal(3, 1, 2025)] });
    expect(p.fuente).toBe('INE – Población residente por fecha, sexo y grupo quinquenal de edad. Total nacional');
    const datos = fake.args[4]?.requests as Array<{ tv: string[]; date?: string }>;
    expect(datos[1]?.date).toBe('20020101:20021231');
    expect(datos[0]?.tv).toEqual(['18:11', '18:12', ...Array.from({ length: 21 }, (_, i) => `20:${String(500 + i)}`)]);
  });
  it('downloadPiramide abre la sesión', async () => {
    const fake = fakeMcp(poblacionFixtures);
    expect((await downloadPiramide({ url: 'u', fetcher: fake.fetcher })).grupos).toHaveLength(18);
  });
});

describe('piezas de la descarga', () => {
  const groups: GroupsResp = { results_by_table: [{ table_id: '5', selected_variables: [{ Id: 1, Nombre: 'Sexo' }, { Id: 2, Nombre: 'Edad' }] }] };
  it('peticionesDe pide todos los grupos de la tabla con todos sus valores', () => {
    expect(peticionesDe(groups, '5')).toEqual([
      { table_id: '5', group_id: '1', top_n: 300 },
      { table_id: '5', group_id: '2', top_n: 300 },
    ]);
    expect(peticionesDe(groups, '7')).toEqual([]);
  });
  it('entradasDe toma las de la tabla y lanza si no hay ninguna', () => {
    const a = { table_id: '9', results: [] };
    const b = { table_id: '5', results: [] };
    const c = { table_id: '5', results: [] };
    expect(entradasDe({ results: [a, b, c] }, '5')).toEqual([b, c]);
    expect(entradasDe({ results: [a, b, c] }, '5')[0]).toBe(b);
    expect(() => entradasDe({ results: [a] }, '5')).toThrow('incompleta');
    expect(() => entradasDe({ results: [] }, '5')).toThrow('incompleta');
  });
  it('fuenteDe conserva la URL del INE y si no usa la de la tabla', () => {
    const t = table(56934, 'Población');
    const con = (url?: string): DataResp['results'][number] => ({ source: { table: { url } }, results: [] });
    expect(fuenteDe(t, con('https://www.ine.es/x'))).toEqual({ nombre: 'INE – Población', url: 'https://www.ine.es/x' });
    expect(fuenteDe(t, con(['http', '//www.ine.es/x'].join(':'))).url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
    expect(fuenteDe(t, con('https://otro.es/www.ine.es/')).url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
    expect(fuenteDe(t, con()).url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
    expect(fuenteDe(t, { results: [] }).url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
  });
  it('lanza si la respuesta de tablas no trae la operación elegida', async () => {
    const sinOperacion = (): ReturnType<typeof poblacionFixtures> => {
      const f = poblacionFixtures() as unknown as unknown[];
      f[1] = { results_by_operation: [{ operation_id: '99', tables: [] }] };
      return f as unknown as ReturnType<typeof poblacionFixtures>;
    };
    const fake = fakeMcp(sinOperacion);
    await expect(fetchPiramide(await connect({ url: 'u', fetcher: fake.fetcher }))).rejects.toThrow('incompleta');
  });
});
