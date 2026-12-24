import { describe, expect, it } from 'vitest';
import { PARO, RENTA } from './cruce.js';
import {
  anuales, chooseValues, downloadRentaParo, fetchRentaParo, indicadorOf, pickRpTable, pickRpTables, pickValue, RP_PLANS, RP_QUERIES, rpGroupRequest, serieOf, seriesOf, slug, TERRITORIOS, tvOf,
} from './renta-paro-data.js';
import { connect } from './session.js';
import { findOperation, type Table, type Value } from './steps.js';
import { CCAA, paroDe, rentaDe, rentaParoMcp, VALORES } from '../tests/renta-paro-mcp.js';

const NOW = new Date('2026-12-23T10:00:00Z');
const T = (Id: number, FK_Periodicidad: number, Nombre: string): Table => ({ Id, FK_Periodicidad, Nombre });
const V = (Id: number, Nombre: string, FK_Variable = 70): Value => ({ Id, Nombre, FK_Variable });
const [renta, paro] = RP_PLANS as [(typeof RP_PLANS)[number], (typeof RP_PLANS)[number]];

describe('renta y paro: elección de tablas, grupos y valores', () => {
  it('cada plan prefiere su tabla por id, luego por nombre y periodicidad, luego la primera', () => {
    const otras = [T(1, 3, 'Otra'), T(2, 12, 'Tasas de paro por sexo y comunidad autónoma'), T(3, 3, 'Tasa de paro por edad y comunidad autónoma')];
    expect(pickRpTable([...otras, T(65334, 3, 'x')], paro)?.Id).toBe(65334);
    expect(pickRpTable(otras, paro)?.Id).toBe(3);
    expect(pickRpTable(otras.slice(0, 2), paro)?.Id).toBe(2);
    expect(pickRpTable([T(1, 3, 'Otra')], paro)?.Id).toBe(1);
    expect(pickRpTable([], renta)).toBeUndefined();
    expect(pickRpTable([T(5, 12, 'Renta por persona y unidad consumo por comunidades autónomas')], renta)?.Id).toBe(5);
    expect(pickRpTable([T(6, 3, 'Renta por persona por comunidades'), T(7, 12, 'Renta por persona por comunidades')], renta)?.Id).toBe(7);
  });
  it('cada plan encuentra su operación por id, por código o por nombre', () => {
    const op = (Id: number, Codigo: string, Nombre: string) => ({ Id, Codigo, Nombre });
    expect([renta, paro].map((p) => findOperation([op(155, 'x', 'x'), op(293, 'y', 'y')], p)?.Id)).toEqual([155, 293]);
    expect([renta, paro].map((p) => findOperation([op(1, 'ECV', 'x'), op(2, 'EPA', 'y')], p)?.Id)).toEqual([1, 2]);
    const nombres = [op(3, 'x', 'Flujos de la Encuesta de Población Activa'), op(1, 'x', 'Encuesta de Condiciones de Vida (ECV)'), op(2, 'y', 'Encuesta de Población Activa (EPA)')];
    expect([renta, paro].map((p) => findOperation(nombres, p)?.Id)).toEqual([1, 2]);
  });
  it('pide todos los territorios (sin filtro) y solo los valores que interesan del resto', () => {
    expect(rpGroupRequest('9947', { Id: 1, Nombre: 'Comunidades y Ciudades Autónomas' })).toEqual({ table_id: '9947', group_id: '1', top_n: 300 });
    expect(rpGroupRequest('9947', { Id: 2, Nombre: 'Renta anual neta media por persona y por unidad de consumo' })).toEqual({ table_id: '9947', group_id: '2', queries: ['renta neta media por persona'] });
    expect(rpGroupRequest('1', { Id: 3, Nombre: 'Sexo' })).toEqual({ table_id: '1', group_id: '3', queries: ['ambos sexos'] });
    expect(rpGroupRequest('1', { Id: 4, Nombre: 'Edad' })).toEqual({ table_id: '1', group_id: '4', queries: ['total'] });
    expect(rpGroupRequest('1', { Id: 5, Nombre: 'Nacionalidad' })).toStrictEqual({ table_id: '1', group_id: '5' });
  });
  it('se queda con el valor de cada grupo por su nombre, o el total, o el primero', () => {
    expect(pickValue('Sexo', [V(1, 'Hombres'), V(2, 'Ambos sexos')]).Id).toBe(2);
    expect(pickValue('Edad', [V(1, 'De 16 a 19 años'), V(2, 'Total')]).Id).toBe(2);
    expect(pickValue('Edad', [V(1, 'De 16 a 19 años'), V(2, 'Todas las edades')]).Id).toBe(2);
    expect(pickValue('Renta', [V(1, 'Renta neta media por unidad de consumo'), V(2, 'Renta neta media por persona')]).Id).toBe(2);
    expect(pickValue('Nacionalidad', [V(1, 'Española'), V(2, 'Total')]).Id).toBe(2);
    expect(pickValue('Nacionalidad', [V(1, 'Española'), V(2, 'Extranjera')]).Id).toBe(1);
    expect(() => pickValue('Sexo', [])).toThrow('incompleta');
  });
  it('separa los territorios (sin el total nacional) de los valores fijos y construye tv con FK_Variable:Id', () => {
    const groups = { results_by_table: [{ table_id: '7', selected_variables: [{ Id: 10, Nombre: 'Comunidades y Ciudades Autónomas' }, { Id: 11, Nombre: 'Sexo' }] }] };
    const values = {
      results: [
        { table_id: '7', group_id: '10', selected_values: [V(16473, 'Total Nacional', 349), V(8997, 'Andalucía'), V(8995, 'Melilla'), V(1, 'TOTAL NACIONAL', 349)] },
        { table_id: '7', group_id: '11', selected_values: [V(454, 'Ambos sexos', 18)] },
        { table_id: '8', group_id: '10', selected_values: [V(1, 'Otra')] },
      ],
    };
    const c = chooseValues('7', groups, values);
    expect(c.territorios.map((v) => v.Nombre)).toEqual(['Andalucía', 'Melilla']);
    expect(tvOf(c)).toEqual(['18:454', '70:8997', '70:8995']);
    expect(() => chooseValues('9', groups, values)).toThrow('territorios');
  });
});

describe('renta y paro: series y valores anuales', () => {
  it('slug quita tildes, comas y espacios', () => {
    expect(['Castilla - La Mancha', 'Asturias, Principado de', 'País Vasco', 'Cataluña', ' (Ceuta) ', 'Zona 51'].map(slug)).toEqual(['castilla-la-mancha', 'asturias-principado-de', 'pais-vasco', 'cataluna', 'ceuta', 'zona-51']);
  });
  it('la serie de un territorio es la que lo nombra; si hay varias, la de los valores fijos', () => {
    const s = [{ Nombre: 'Tasa. Hombres. Aragón. Total. ' }, { Nombre: 'Tasa. Ambos sexos. Aragón. Total. ' }, { Nombre: 'Tasa. Ambos sexos. Andalucía. Total. ' }];
    expect(serieOf(s, V(1, 'Aragón'), [V(2, 'Ambos sexos')])).toBe(s[1]);
    expect(serieOf(s, V(1, 'Aragón'), [V(2, 'Mujeres')])).toBe(s[0]);
    expect(serieOf(s, V(1, 'Ceuta'), [])).toBeUndefined();
    expect(serieOf([{}], V(1, 'Ceuta'), [])).toBeUndefined();
  });
  it('con varios valores fijos, la serie que los nombra todos, no la que solo nombra alguno', () => {
    const s = [{ Nombre: 'Tasa. Ambos sexos. Aragón. De 16 a 19 años. ' }, { Nombre: 'Tasa. Ambos sexos. Aragón. Total. ' }];
    expect(serieOf(s, V(1, 'Aragón'), [V(2, 'Ambos sexos'), V(3, 'Total')])).toBe(s[1]);
  });
  it('serie anual: un valor por año; trimestral: media (2 decimales) solo de los años con 4 trimestres', () => {
    expect(anuales([{ Anyo: 2023, Valor: 3, Periodo: { Codigo: '01' } }, { Anyo: 2022, Valor: 2 }])).toEqual({ '2022': 2, '2023': 3 });
    const q = (Anyo: number, Codigo: string, Valor: number) => ({ Anyo, Valor, Periodo: { Codigo } });
    expect(anuales([q(2023, 'I', 9), q(2022, 'IV', 4), q(2022, 'III', 3), q(2022, 'II', 2.01), q(2022, 'I', 1)])).toEqual({ '2022': 2.5 });
    expect(anuales([q(2022, 'I', 1), q(2022, 'II', 1), q(2022, 'III', 1), q(2022, 'IV', 1.333)])).toEqual({ '2022': 1.08 });
    expect(anuales([])).toEqual({});
  });
  it('rechaza un dato sin valor numérico o sin año', () => {
    for (const o of [{ Anyo: 2022, Valor: null }, { Anyo: 2022, Valor: '1' }, { Anyo: 2022, Valor: NaN }, { Valor: 1 }, { Anyo: 2022.5, Valor: 1 }]) {
      expect(() => anuales([o as never]), JSON.stringify(o)).toThrow('formato distinto');
    }
  });
  it('indicadorOf exige los 19 territorios y una serie para cada uno', () => {
    const territorios = CCAA.map(([id, n]) => V(id, n));
    const series = CCAA.map(([, n]) => ({ Nombre: `${n}. Renta neta media por persona. Total. `, Data: [{ Anyo: 2022, Valor: 1 }] }));
    const b = indicadorOf(renta, T(9947, 12, 'x'), { territorios, fijos: [] }, series);
    expect(Object.keys(b.territorios)).toHaveLength(TERRITORIOS);
    expect(b.territorios['castilla-la-mancha']).toEqual({ nombre: 'Castilla - La Mancha', datos: { '2022': 1 } });
    expect(b).toMatchObject({ nombre: 'Renta neta media por persona', unidad: '€', fuente: 'INE – Encuesta de Condiciones de Vida (https://www.ine.es/jaxiT3/Tabla.htm?t=9947)' });
    expect(() => indicadorOf(renta, T(1, 12, 'x'), { territorios: territorios.slice(1), fijos: [] }, series)).toThrow('18 territorios en lugar de 19');
    expect(() => indicadorOf(renta, T(1, 12, 'x'), { territorios, fijos: [] }, series.slice(1))).toThrow('Sin datos de Andalucía');
    const sinNombre = CCAA.map((_, i) => ({ Nombre: `Serie ${i}`, Data: [{ Anyo: 2022, Valor: i }] }));
    expect(indicadorOf(renta, T(1, 12, 'x'), { territorios, fijos: [] }, sinNombre).territorios['melilla']?.datos).toEqual({ '2022': 18 });
    expect(() => indicadorOf(renta, T(1, 12, 'x'), { territorios, fijos: [] }, sinNombre.slice(1))).toThrow('Sin datos de Andalucía');
    expect(indicadorOf(renta, T(1, 12, 'x'), { territorios, fijos: [] }, series.map((s) => ({ Nombre: s.Nombre }))).territorios['ceuta']?.datos).toEqual({});
  });
  it('seriesOf busca la tabla por id y, si no, por posición', () => {
    const r = [{ table_id: '2', results: [{ Nombre: 'b' }] }, { table_id: 9947, results: [{ Nombre: 'a' }] }];
    expect(seriesOf(r, T(9947, 12, ''), 0)).toEqual([{ Nombre: 'a' }]);
    expect(seriesOf([{ results: [{ Nombre: 'c' }] }], T(5, 12, ''), 0)).toEqual([{ Nombre: 'c' }]);
    expect(() => seriesOf([], T(5, 12, ''), 0)).toThrow('incompleta');
  });
});

describe('renta y paro: descarga por el MCP (5 pasos en una sesión)', () => {
  it('devuelve los dos indicadores de los 19 territorios con los valores servidos', async () => {
    const mcp = rentaParoMcp();
    const src = await downloadRentaParo({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, NOW);
    expect(src.fecha_descarga).toBe('2026-12-23');
    const r = src.indicadores[RENTA];
    const p = src.indicadores[PARO];
    expect(Object.keys(r?.territorios ?? {})).toHaveLength(19);
    expect(r?.territorios['andalucia']).toEqual({ nombre: 'Andalucía', datos: { '2021': rentaDe(0, 2021), '2022': rentaDe(0, 2022), '2023': rentaDe(0, 2023) } });
    expect(p?.territorios['melilla']).toEqual({ nombre: 'Melilla', datos: { '2021': paroDe(18, 2021), '2022': paroDe(18, 2022) } });
    expect(p).toMatchObject({ nombre: 'Tasa de paro (media anual)', unidad: '%', fuente: 'INE – Encuesta de Población Activa (https://www.ine.es/jaxiT3/Tabla.htm?t=65334)' });
  });
  it('hace las 5 llamadas en orden, con las dos operaciones y tablas a la vez y tv solo del paso 4', async () => {
    const mcp = rentaParoMcp();
    const log: string[] = [];
    await fetchRentaParo(await connect({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher, log: (tool, serie) => log.push(`${serie} ${tool}`) }));
    expect(log).toEqual(mcp.calls.map((c) => `renta+paro ${c.tool}`));
    expect(mcp.calls.map((c) => c.tool)).toEqual(['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data']);
    const [s1, s2, s3, s4, s5] = mcp.calls.map((c) => c.params);
    expect(s1).toEqual({ queries: ['encuesta de condiciones de vida', 'ECV', 'renta', 'encuesta de población activa', 'EPA', 'paro'] });
    expect(RP_QUERIES).toEqual(s1?.queries);
    expect(s2).toEqual({
      operations: [
        { operation_id: '155', queries: ['renta por persona y unidad de consumo por comunidades autónomas', 'renta comunidades autónomas'] },
        { operation_id: '293', queries: ['tasas de paro por distintos grupos de edad sexo y comunidad autónoma', 'tasa de paro comunidad autónoma'] },
      ],
    });
    expect(s3).toEqual({ requests: [{ table_id: '9947' }, { table_id: '65334' }] });
    expect(s4?.det).toBe(0);
    const req5 = s5?.requests as Array<{ table_id: string; tv: string[]; nult: number }>;
    expect(req5.map((r) => [r.table_id, r.tv.length, r.nult])).toEqual([['9947', 20, 8], ['65334', 21, 40]]);
    expect(req5[1]?.tv.slice(0, 2)).toEqual(['18:454', '356:15668']);
    expect(req5.flatMap((r) => r.tv)).not.toContain('349:16473');
  });
  it('sin tablas de una operación en el paso 2, la descarga se rechaza', () => {
    const r = { results_by_operation: [{ operation_id: '155', tables: [T(9947, 12, 'x')] }] };
    expect(() => pickRpTables(r, ['155', '293'])).toThrow('incompleta');
    expect(pickRpTables({ results_by_operation: [...r.results_by_operation, { operation_id: '293', tables: [T(65334, 3, 'y')] }] }, ['155', '293']).map((t) => t.Id)).toEqual([9947, 65334]);
  });
  it('rechaza la descarga entera si un valor no es numérico', async () => {
    const mcp = rentaParoMcp({ ...VALORES, paro: (i, y, q) => (i === 3 && y === 2022 && q === 2 ? 'n/d' : VALORES.paro(i, y, q)) });
    await expect(downloadRentaParo({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher })).rejects.toThrow('formato distinto');
  });
});
