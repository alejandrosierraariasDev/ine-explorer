import { describe, expect, it } from 'vitest';
import { epaFixtures, fakeEpaMcp, SID, TOOLS, type EpaFixtures } from '../tests/fake.js';
import { PARO_ID } from './comparar.js';
import {
  codigoOf,
  downloadParo,
  EPA_QUERIES,
  fetchParoData,
  kindOf,
  NULT,
  PARO_FUENTE_NOMBRE,
  PARO_INDICADOR,
  PARO_UNIDAD,
  paroCompararOf,
  paroTv,
  paroValueRequests,
  periodOf,
  pickOperation,
  pickParoTable,
  quarterOf,
  TABLE_QUERIES,
  tableUrl,
  TERRITORIOS,
  territoryRecords,
  toParoRecords,
  variablesOf,
} from './paro-data.js';
import type { Table } from './steps.js';

const NOW = new Date('2026-12-20T10:00:00Z');
const CCAA_TV = Array.from({ length: 19 }, (_, i) => `70:${i < 11 ? 8997 + i : 9100 + i}`);
const table = (Id: number, Nombre: string, FK_Periodicidad = 3): Table => ({ Id, Nombre, FK_Periodicidad });

describe('constantes del contrato', () => {
  it('pide la EPA, su tabla de tasas de paro por comunidad y 16 trimestres de los 19 territorios', () => {
    expect(EPA_QUERIES).toEqual(['EPA', 'encuesta de población activa', 'tasa de paro', 'paro']);
    expect(TABLE_QUERIES).toEqual(['tasas de paro', 'comunidad autónoma', 'sexo', 'edad']);
    expect([NULT, TERRITORIOS]).toEqual([16, 19]);
    expect([PARO_INDICADOR, PARO_UNIDAD, PARO_FUENTE_NOMBRE]).toEqual(['Tasa de paro. Ambos sexos. Total edades', '%', 'INE – Encuesta de Población Activa (EPA)']);
    expect(tableUrl('65334')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=65334');
  });
});

describe('elección de la operación y de la tabla', () => {
  it('la operación es la EPA: por su código y, si no, por su nombre', () => {
    expect(pickOperation(epaFixtures()[0].operations).Id).toBe(30308);
    expect(pickOperation([{ Id: 1, Nombre: 'Paro registrado', Codigo: 'PR' }, { Id: 2, Nombre: 'Encuesta de población activa', Codigo: 'X' }]).Id).toBe(2);
    expect(() => pickOperation([{ Id: 1, Nombre: 'Paro registrado', Codigo: 'PR' }])).toThrow('Respuesta MCP incompleta');
  });
  it('la tabla es la de tasas de paro por comunidad autónoma, trimestral, nunca la de provincias', () => {
    expect(pickParoTable(epaFixtures()[1].results_by_operation[0]?.tables ?? []).Id).toBe(65334);
    expect(pickParoTable([table(1, 'Tasas de paro por comunidad. Anual', 12), table(2, 'Tasa de paro por comunidad', 12)]).Id).toBe(1);
    expect(pickParoTable([table(1, 'Tasas de paro por provincia y comunidad'), table(2, 'TASA DE PARO por Comunidad autónoma', 12)]).Id).toBe(2);
    expect(() => pickParoTable([table(1, 'Activos por comunidad'), table(2, 'Tasas de paro por sexo')])).toThrow('Respuesta MCP incompleta');
  });
});

describe('variables y filtros', () => {
  it('reconoce cada variable por su nombre', () => {
    expect(['Comunidades y Ciudades Autónomas', 'CCAA', 'Territorio', 'Sexo', 'Edad', 'Tipo de dato'].map(kindOf)).toEqual(['ccaa', 'ccaa', 'ccaa', 'sexo', 'edad', 'otro']);
  });
  it('pide todas las comunidades, ambos sexos y el total de edades, en una petición por variable', () => {
    const vars = [...variablesOf('65334', epaFixtures()[2]), { Id: 9, Nombre: 'Tipo de dato' }];
    expect(paroValueRequests('65334', vars)).toEqual([
      { table_id: '65334', group_id: '18', queries: ['ambos sexos'] },
      { table_id: '65334', group_id: '70', top_n: 60 },
      { table_id: '65334', group_id: '356', queries: ['total'] },
      { table_id: '65334', group_id: '9' },
    ]);
    expect(variablesOf('otra', epaFixtures()[2])).toEqual([]);
  });
  it('monta tv solo con los objetos del paso 4 (FK_Variable:Id) y descarta el total nacional', () => {
    const fx = epaFixtures();
    const { tv, ccaa } = paroTv('65334', variablesOf('65334', fx[2]), fx[3]);
    expect(tv).toEqual(['18:451', ...CCAA_TV, '356:15667']);
    expect(ccaa).toHaveLength(19);
    expect(ccaa.map((v) => v.Nombre)).not.toContain('Total Nacional');
    expect(ccaa[0]?.Nombre).toBe('Andalucía');
    expect(ccaa[18]?.Nombre).toBe('Melilla');
  });
  it('elige el total de edad que empieza por «Total», ambos sexos y, en otras variables, el total', () => {
    const vars = [{ Id: 1, Nombre: 'Edad' }, { Id: 2, Nombre: 'Sexo' }, { Id: 3, Nombre: 'Unidad' }];
    const v = (Id: number, Nombre: string) => ({ Id, FK_Variable: 9, Nombre });
    const values = {
      results: [
        { table_id: 't', group_id: '1', selected_values: [v(10, 'De 16 a 24 (total parcial)'), v(11, 'total')] },
        { table_id: 't', group_id: '2', selected_values: [v(20, 'Hombres'), v(21, 'AMBOS SEXOS')] },
        { table_id: 't', group_id: '3', selected_values: [v(30, 'Tasa'), v(31, 'TOTAL')] },
      ],
    };
    expect(paroTv('t', vars, values).tv).toEqual(['9:11', '9:21', '9:31']);
  });
  it('sin el valor buscado toma el primero devuelto; sin ninguno, falla; otras tablas no cuentan', () => {
    const fx = epaFixtures();
    const vars = [{ Id: 9, Nombre: 'Tipo de dato' }];
    const values = { results: [{ table_id: '65334', group_id: '9', selected_values: [{ Id: 5, FK_Variable: 3, Nombre: 'Tasa' }] }, { table_id: 'otra', group_id: '9', selected_values: [{ Id: 6, FK_Variable: 3, Nombre: 'Total' }] }] };
    expect(paroTv('65334', vars, values).tv).toEqual(['3:5']);
    expect(() => paroTv('65334', vars, { results: [{ table_id: '65334', group_id: '9', selected_values: [] }] })).toThrow('Respuesta MCP incompleta');
    expect(paroTv('65334', variablesOf('65334', fx[2]), { results: [] })).toEqual({ tv: [], ccaa: [] });
  });
});

describe('trimestres de las observaciones', () => {
  it('salen del nombre del periodo («T3»), de su código o del mes de la fecha', () => {
    expect(quarterOf({ Periodo: { Codigo: 'III', Nombre: 'T3' } })).toBe('3');
    expect(quarterOf({ Periodo: { Codigo: '2' } })).toBe('2');
    expect(quarterOf({ Periodo: { Codigo: 't4' } })).toBe('4');
    expect(['I', 'II', 'III', 'IV'].map((Codigo) => quarterOf({ Periodo: { Codigo } }))).toEqual(['1', '2', '3', '4']);
    expect(quarterOf({ Periodo: { Codigo: 'XT2', Nombre: 'T22' } })).toBeUndefined();
    expect(['01', '04', '07', '10'].map((m) => quarterOf({ Fecha: `2025-${m}-01T00:00:00.000+02:00` }))).toEqual(['1', '2', '3', '4']);
    expect(quarterOf({ Fecha: '2025-05-01T00:00:00.000+02:00', Periodo: { Codigo: 'M05', Nombre: 'M05' } })).toBeUndefined();
    expect(quarterOf({})).toBeUndefined();
  });
  it('dan el periodo AAAATn con el año de la observación o, si no lo trae, el de la fecha', () => {
    expect(periodOf({ Anyo: 2026, Periodo: { Nombre: 'T3' } })).toBe('2026T3');
    expect(periodOf({ Fecha: '2024-10-01T00:00:00.000+01:00' })).toBe('2024T4');
    expect(periodOf({ Anyo: 2026, Periodo: { Nombre: 'M05' } })).toBeUndefined();
    expect(periodOf({ Periodo: { Nombre: 'T1' } })).toBeUndefined();
  });
  it('el año ha de ser de 4 cifras exactas', () => {
    expect(periodOf({ Anyo: 12026, Periodo: { Nombre: 'T1' } })).toBeUndefined();
    expect(periodOf({ Anyo: 2026.5, Periodo: { Nombre: 'T1' } })).toBeUndefined();
  });
});

describe('registros de la tasa de paro', () => {
  it('una tasa numérica por trimestre, del más antiguo al más reciente', () => {
    const data = [
      { Anyo: 2026, Valor: 10.5, Periodo: { Nombre: 'T2' } },
      { Anyo: 2026, Valor: 11, Periodo: { Nombre: 'T1' } },
      { Anyo: 2025, Valor: Number.NaN, Periodo: { Nombre: 'T4' } },
      { Anyo: 2025, Periodo: { Nombre: 'T3' } },
      { Anyo: 2025, Valor: 9, Periodo: { Nombre: 'M01' } },
    ];
    expect(territoryRecords('Aragón', data, 'F', '2026-12-20')).toEqual([
      { indicador: PARO_INDICADOR, territorio: 'Aragón', periodo: '2026T1', valor: 11, unidad: '%', fuente: 'F', fecha_descarga: '2026-12-20' },
      { indicador: PARO_INDICADOR, territorio: 'Aragón', periodo: '2026T2', valor: 10.5, unidad: '%', fuente: 'F', fecha_descarga: '2026-12-20' },
    ]);
  });
  it('asigna cada serie a su comunidad por el nombre y exige los 19 territorios', () => {
    const fx = epaFixtures();
    const { ccaa } = paroTv('65334', variablesOf('65334', fx[2]), fx[3]);
    const series = fx[4].results[0]?.results ?? [];
    const records = toParoRecords(series, ccaa, '65334', NOW);
    expect(records).toHaveLength(19 * 16);
    expect(records[0]).toMatchObject({ territorio: 'Andalucía', periodo: '2022T4', fuente: `INE – Encuesta de Población Activa (EPA) (${tableUrl(65334)})`, fecha_descarga: '2026-12-20' });
    expect(records.at(-1)).toMatchObject({ territorio: 'Melilla', periodo: '2026T3' });
    expect(() => toParoRecords(series.filter((s) => !s.Nombre.includes('Ceuta')), ccaa, '65334', NOW)).toThrow('de 18 territorios, no de 19');
    expect(() => toParoRecords(series, [...ccaa, { Id: 1, Nombre: 'Otra' }], '65334', NOW)).not.toThrow();
  });
});

describe('descarga de la tasa de paro por el MCP', () => {
  it('hace los 5 pasos en orden en su propia sesión, con los argumentos del contrato', async () => {
    const fake = fakeEpaMcp();
    const records = await downloadParo({ url: 'u', fetcher: fake.fetcher }, NOW);
    expect(fake.methods.slice(0, 2)).toEqual(['initialize', 'notifications/initialized']);
    expect(fake.calls).toEqual(TOOLS);
    expect(fake.args[0]).toEqual({ queries: EPA_QUERIES });
    expect(fake.args[1]).toEqual({ operations: [{ operation_id: '30308', queries: TABLE_QUERIES }] });
    expect(fake.args[2]).toEqual({ requests: [{ table_id: '65334' }] });
    expect(fake.args[3]).toMatchObject({ det: 0 });
    expect(fake.args[4]).toEqual({ requests: [{ table_id: '65334', tv: ['18:451', ...CCAA_TV, '356:15667'], nult: NULT }] });
    expect(new Set(records.map((r) => r.territorio)).size).toBe(19);
    expect(records.find((r) => r.territorio === 'Andalucía' && r.periodo === '2026T3')?.valor).toBeCloseTo(18.2, 6);
  });
  it('falla si el INE no trae datos o falta la tabla', async () => {
    const empty = (): EpaFixtures => {
      const fx = epaFixtures();
      fx[4].results = [{ table_id: '65334', results: [] }];
      return fx;
    };
    await expect(downloadParo({ url: 'u', fetcher: fakeEpaMcp(empty).fetcher }, NOW)).rejects.toThrow('de 0 territorios');
    const sinSeries = (): EpaFixtures => {
      const fx = epaFixtures();
      fx[4].results = [{ table_id: '65334' } as EpaFixtures[4]['results'][0]];
      return fx;
    };
    await expect(downloadParo({ url: 'u', fetcher: fakeEpaMcp(sinSeries).fetcher }, NOW)).rejects.toThrow('de 0 territorios');
    const sinTabla = (): EpaFixtures => {
      const fx = epaFixtures();
      fx[1].results_by_operation = [];
      return fx;
    };
    await expect(downloadParo({ url: 'u', fetcher: fakeEpaMcp(sinTabla).fetcher }, NOW)).rejects.toThrow('Respuesta MCP incompleta');
  });
  it('anota cada llamada con su herramienta y la serie «paro-ccaa»', async () => {
    const log: string[] = [];
    await downloadParo({ url: 'u', fetcher: fakeEpaMcp().fetcher, log: (tool, series) => log.push(`${series} ${tool}`) }, NOW);
    expect(log).toEqual(TOOLS.map((t) => `paro-ccaa ${t}`));
  });
});

describe('descarga de la tasa de paro: tablas y sesión', () => {
  it('toma las tablas de la operación elegida aunque el paso 2 traiga antes las de otra', async () => {
    const otraAntes = (): EpaFixtures => {
      const fx = epaFixtures();
      fx[1].results_by_operation = [{ operation_id: '999', tables: [] }, ...fx[1].results_by_operation];
      return fx;
    };
    const records = await downloadParo({ url: 'u', fetcher: fakeEpaMcp(otraAntes).fetcher }, NOW);
    expect(records.length).toBeGreaterThan(0);
  });
  it('en una sesión ya abierta no vuelve a conectar', async () => {
    const fake = fakeEpaMcp();
    await fetchParoData({ url: 'u', fetcher: fake.fetcher, headers: { 'mcp-session-id': SID } });
    expect(fake.methods).not.toContain('initialize');
    expect(fake.calls).toHaveLength(5);
  });
});

describe('respuesta de «comparar territorios»', () => {
  it('agrupa los registros por territorio, en el orden del INE, con los campos del contrato', () => {
    const r = (territorio: string, periodo: string, valor: number) => ({ indicador: PARO_INDICADOR, territorio, periodo, valor, unidad: '%', fuente: 'F', fecha_descarga: '2026-12-20' });
    const out = paroCompararOf([r('Madrid, Comunidad de', '2026T1', 9), r('Madrid, Comunidad de', '2026T2', 8.5), r('Castilla - La Mancha', '2026T1', 12)]);
    expect(out).toEqual({
      indicador: PARO_ID,
      nombre: PARO_INDICADOR,
      unidad: '%',
      fuente: 'F',
      fecha_descarga: '2026-12-20',
      total_territorios: 2,
      territorios: [
        { codigo: 'madrid-comunidad-de', nombre: 'Madrid, Comunidad de', datos: [{ periodo: '2026T1', valor: 9 }, { periodo: '2026T2', valor: 8.5 }] },
        { codigo: 'castilla-la-mancha', nombre: 'Castilla - La Mancha', datos: [{ periodo: '2026T1', valor: 12 }] },
      ],
    });
  });
  it('sin registros no inventa nada', () => {
    expect(paroCompararOf([])).toEqual({ indicador: PARO_ID, nombre: PARO_INDICADOR, unidad: '%', fuente: '', fecha_descarga: '', total_territorios: 0, territorios: [] });
  });
  it('el código del territorio va sin tildes, en minúsculas y con guiones', () => {
    expect(['Andalucía', 'Balears, Illes', 'País Vasco', 'Rioja, La', ' Ceuta '].map(codigoOf)).toEqual(['andalucia', 'balears-illes', 'pais-vasco', 'rioja-la', 'ceuta']);
  });
});
