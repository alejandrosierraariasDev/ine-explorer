import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { fakeRes } from '../tests/fake-res.js';
import { ccaaFixtures, fakeCcaaMcp, NOMBRES_INE, TABLA_CCAA, valorCcaa } from '../tests/fake-ccaa.js';
import { comunidadDe, ocupadosOf, rutaOcupados, sinTildes, TERRITORIO_INE, TERRITORIOS } from './ocupados.js';
import { chooseCcaa, downloadOcupadosTerritorio, extraCcaa, fetchOcupadosTerritorio, GRUPO_CCAA, pesoTabla, pickTableCcaa } from './ocupados-data.js';
import { cacheDe, comunidadDeUrl, createOcupadosTerritorios, serveOcupadosTerritorio } from './ocupados-route.js';
import { connect } from './session.js';
import type { Table, Value } from './steps.js';

const NOW = new Date('2026-12-18T10:00:00Z');
const andalucia = comunidadDe('andalucia') as NonNullable<ReturnType<typeof comunidadDe>>;
const valores = (nombres: string[]): Value[] => nombres.map((Nombre, i) => ({ Id: i + 1, FK_Variable: 70, Nombre }));

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('nombres de las comunidades en el INE', () => {
  const comunidades = TERRITORIOS.slice(1);
  it('hay una expresión por cada una de las 17 comunidades del selector, y ninguna para España', () => {
    expect(Object.keys(TERRITORIO_INE)).toEqual(comunidades.map((t) => t.slug));
    expect(comunidadDe('espana')).toBeUndefined();
    expect(comunidadDe('ceuta')).toBeUndefined();
    expect(comunidadDe('galicia')).toEqual({ nombre: 'Galicia', slug: 'galicia', ine: TERRITORIO_INE['galicia'] });
  });
  it('cada una reconoce el nombre oficial del INE, y solo el suyo (nunca el total nacional ni Ceuta o Melilla)', () => {
    const oficiales = NOMBRES_INE.slice(1, 18);
    comunidades.forEach((t, i) => {
      const ine = TERRITORIO_INE[t.slug] as RegExp;
      expect(NOMBRES_INE.filter((n) => ine.test(sinTildes(n)))).toEqual([oficiales[i]]);
    });
  });
});

describe('nombres de las comunidades en el INE: variantes', () => {
  const comunidades = TERRITORIOS.slice(1);
  it('también reconoce el nombre del selector y las variantes usuales', () => {
    for (const t of comunidades) expect((TERRITORIO_INE[t.slug] as RegExp).test(sinTildes(t.nombre))).toBe(true);
    const variantes: Array<[string, string]> = [
      ['asturias', 'Principado de Asturias'],
      ['asturias', 'Asturias'],
      ['baleares', 'Illes Balears'],
      ['baleares', 'Islas Baleares'],
      ['cataluna', 'Catalunya'],
      ['castilla-la-mancha', 'Castilla La Mancha'],
      ['comunidad-valenciana', 'Comunidad Valenciana'],
      ['madrid', 'Comunidad de Madrid'],
      ['madrid', 'Madrid'],
      ['murcia', 'Región de Murcia'],
      ['murcia', 'Murcia'],
      ['navarra', 'Comunidad Foral de Navarra'],
      ['navarra', 'Navarra'],
      ['pais-vasco', 'Euskadi'],
      ['la-rioja', 'La Rioja'],
      ['andalucia', '01 Andalucía'],
    ];
    for (const [slug, nombre] of variantes) expect([slug, (TERRITORIO_INE[slug] as RegExp).test(sinTildes(nombre))]).toEqual([slug, true]);
    expect((TERRITORIO_INE['andalucia'] as RegExp).test(sinTildes('Total Andalucía'))).toBe(false);
  });
  it('cada nombre tiene que ser el nombre entero, sin nada delante ni detrás', () => {
    const nombres = [...NOMBRES_INE.slice(1, 18), ...TERRITORIOS.slice(1).map((t) => t.nombre), 'Principado de Asturias', 'Illes Balears', 'Comunidad de Madrid', 'Región de Murcia', 'Comunidad Foral de Navarra', 'Euskadi', 'Catalunya', 'Islas Baleares'];
    const todas = Object.values(TERRITORIO_INE);
    for (const n of nombres) {
      const base = sinTildes(n);
      expect([n, todas.filter((r) => r.test(base)).length]).toEqual([n, 1]);
      expect([n, todas.some((r) => r.test(`total ${base}`) || r.test(`${base} total`))]).toEqual([n, false]);
    }
    expect((TERRITORIO_INE['madrid'] as RegExp).test(sinTildes('Madrid, Comunidad de. Total'))).toBe(false);
  });
  it('compara sin tildes, mayúsculas, espacios de sobra ni código delante', () => {
    expect(sinTildes('  CASTILLA   y León ')).toBe('castilla y leon');
    expect(sinTildes('09 Cataluña')).toBe('cataluna');
    expect(sinTildes('Año 2026')).toBe('ano 2026');
    expect(sinTildes('2026')).toBe('2026');
    expect(sinTildes('Año 2026 x')).toBe('ano 2026 x');
  });
  it('ruta de la consulta de cada territorio', () => {
    expect(rutaOcupados('andalucia')).toBe('/data/ocupados-sector/andalucia.json');
  });
  it('ocupadosOf pone el territorio pedido y, si no, España', () => {
    expect(ocupadosOf([], 'u', 'f', 'Galicia').territorio).toBe('Galicia');
    expect(ocupadosOf([], 'u', 'f').territorio).toBe('España');
  });
});

describe('pickTableCcaa', () => {
  const table = (Id: number, Nombre: string, FK_Periodicidad = 3): Table => ({ Id, Nombre, FK_Periodicidad });
  it('elige la tabla de ocupados por sector y comunidad autónoma, trimestral si hay varias', () => {
    const tablas = [
      table(1, 'Ocupados por sexo y sector económico'),
      table(2, 'Ocupados por sector económico y comunidad autónoma. Anual', 12),
      table(3, 'Ocupados por sector económico y comunidad autónoma'),
      table(4, 'Parados por sector y comunidad autónoma'),
      table(5, 'Ocupados por comunidad autónoma y sexo'),
    ];
    expect(pickTableCcaa(tablas)?.Id).toBe(3);
    expect(pickTableCcaa(tablas.slice(0, 2))?.Id).toBe(2);
    expect(pickTableCcaa([table(6, 'Ocupados por sector y ciudades autónomas', 1)])?.Id).toBe(6);
    expect(pickTableCcaa([tablas[0] as Table, tablas[3] as Table, tablas[4] as Table])).toBeUndefined();
    expect(pickTableCcaa([])).toBeUndefined();
  });
  it('prefiere valores absolutos, luego trimestral y luego vigente', () => {
    const pct = table(7, 'Ocupados por sector y comunidad autónoma. Porcentajes');
    const anual = table(8, 'Ocupados por sector y comunidad autónoma', 12);
    const cerrada = { ...table(9, 'Ocupados por sector y comunidad autónoma'), FechaRef_fin: '2020' };
    const vigente = { ...table(10, 'Ocupados por sector y comunidad autónoma'), FechaRef_fin: 'null' };
    expect(pickTableCcaa([pct, anual])?.Id).toBe(8);
    expect(pickTableCcaa([pct, cerrada, anual])?.Id).toBe(9);
    expect(pickTableCcaa([pct, cerrada, vigente, anual])?.Id).toBe(10);
    expect(pickTableCcaa([pct, cerrada, { ...table(11, 'Ocupados por sector y comunidad autónoma'), FechaRef_fin: null }])?.Id).toBe(11);
    expect(pesoTabla(pct)).toBe(4);
    expect(pesoTabla(anual)).toBe(2);
    expect(pesoTabla(cerrada)).toBe(1);
    expect(pesoTabla(vigente)).toBe(0);
    expect(pesoTabla({ ...table(12, 'Porcentaje', 1), FechaRef_fin: '2020' })).toBe(7);
    expect(pickTableCcaa([table(13, 'Ocupados por sector y comunidad autónoma'), table(14, 'Ocupados por sector y comunidad autónoma')])?.Id).toBe(13);
  });
});

describe('chooseCcaa', () => {
  const pick = chooseCcaa(andalucia.ine);
  it('en el grupo de las comunidades se queda solo con la pedida, nunca con el total nacional', () => {
    expect(pick('Comunidades y Ciudades Autónomas', valores(['Total Nacional', 'Aragón', 'Andalucía'])).map((v) => v.Id)).toEqual([3]);
    expect(pick('Comunidad autónoma', valores(['Total Nacional', 'Andalucía'])).map((v) => v.Id)).toEqual([2]);
    expect(pick('CCAA', valores(['Andalucía'])).map((v) => v.Id)).toEqual([1]);
  });
  it('lanza si la comunidad no está', () => {
    expect(() => pick('Comunidades y Ciudades Autónomas', valores(['Total Nacional', 'Aragón']))).toThrow('comunidad pedida');
  });
  it('en los demás grupos elige como en España', () => {
    expect(pick('Sexo', valores(['Hombres', 'Ambos sexos'])).map((v) => v.Id)).toEqual([2]);
    expect(pick('Sector económico', valores(['Total', 'Servicios', 'Agricultura', 'Construcción', 'Industria'])).map((v) => v.Id)).toEqual([3, 5, 4, 2]);
  });
  it('el grupo de las comunidades se reconoce por su nombre y se pide entero', () => {
    for (const g of ['Comunidades y Ciudades Autónomas', 'comunidad', 'Ciudad autónoma', 'CCAA']) expect(GRUPO_CCAA.test(g)).toBe(true);
    for (const g of ['Sexo', 'Sector económico', 'Edad']) expect(GRUPO_CCAA.test(g)).toBe(false);
    expect(extraCcaa({ Id: 2, Nombre: 'Comunidades y Ciudades Autónomas' })).toEqual({ top_n: 300 });
    expect(extraCcaa({ Id: 1, Nombre: 'Sexo' })).toEqual({});
  });
});

describe('fetchOcupadosTerritorio', () => {
  it('hace las 5 llamadas en orden con los ids devueltos y da los ocupados de la comunidad pedida', async () => {
    const fake = fakeCcaaMcp();
    const o = await fetchOcupadosTerritorio(await connect({ url: 'u', fetcher: fake.fetcher }), andalucia, NOW);
    expect(fake.calls).toEqual(['ine_select_operation', 'ine_select_multiple_tables', 'ine_select_multiple_table_groups', 'ine_select_multiple_values', 'ine_select_multiple_table_data']);
    expect(fake.args[0]).toEqual({ queries: ['EPA', 'encuesta de población activa', 'ocupados'] });
    expect(fake.args[1]).toEqual({ operations: [{ operation_id: '30', queries: ['ocupados sector comunidad autónoma', 'ocupados sector económico comunidad', 'ocupados sector comunidades'] }], top_n: 500 });
    expect(fake.args[2]).toEqual({ requests: [{ table_id: TABLA_CCAA }] });
    expect(fake.args[3]).toEqual({ det: 0, requests: [{ table_id: TABLA_CCAA, group_id: '1' }, { table_id: TABLA_CCAA, group_id: '2', top_n: 300 }, { table_id: TABLA_CCAA, group_id: '3' }] });
    expect(fake.args[4]).toEqual({ requests: [{ table_id: TABLA_CCAA, tv: ['18:451', '70:8997', '12:501', '12:502', '12:503', '12:504'], nult: 40 }] });
    expect(o.territorio).toBe('Andalucía');
    expect(o.fecha_descarga).toBe('2026-12-18');
    expect(o.fuente_url).toBe(`https://www.ine.es/jaxiT3/Tabla.htm?t=${TABLA_CCAA}`);
    expect(o.datos).toHaveLength(8);
    expect(o.datos[0]).toEqual({ periodo: '2024-T1', agricultura: valorCcaa(1, 0, 0), industria: valorCcaa(1, 1, 0), construccion: valorCcaa(1, 2, 0), servicios: valorCcaa(1, 3, 0) });
  });
  it('downloadOcupadosTerritorio abre la sesión y cada comunidad trae lo suyo', async () => {
    const galicia = comunidadDe('galicia') as NonNullable<ReturnType<typeof comunidadDe>>;
    const o = await downloadOcupadosTerritorio({ url: 'u', fetcher: fakeCcaaMcp().fetcher }, galicia, NOW);
    expect(o.territorio).toBe('Galicia');
    expect(o.datos.at(-1)).toMatchObject({ periodo: '2025-T4', servicios: valorCcaa(12, 3, 7) });
  });
  it('falla si no hay tabla por comunidades o si la comunidad no está en ella', async () => {
    const sinTabla = ccaaFixtures();
    sinTabla[1].results_by_operation[0]?.tables.splice(1, 2);
    await expect(downloadOcupadosTerritorio({ url: 'u', fetcher: fakeMcp(() => sinTabla).fetcher }, andalucia, NOW)).rejects.toThrow('incompleta');
    const sinComunidad = ccaaFixtures();
    const grupo = sinComunidad[3].results[1];
    if (grupo !== undefined) grupo.selected_values = grupo.selected_values.filter((v) => v.Nombre !== 'Andalucía');
    await expect(downloadOcupadosTerritorio({ url: 'u', fetcher: fakeMcp(() => sinComunidad).fetcher }, andalucia, NOW)).rejects.toThrow('comunidad pedida');
  });
});

describe('comunidadDeUrl', () => {
  it('reconoce la consulta de una comunidad (con o sin query), no la de España ni otras', () => {
    expect(comunidadDeUrl('/data/ocupados-sector/andalucia.json')?.nombre).toBe('Andalucía');
    expect(comunidadDeUrl('/data/ocupados-sector/la-rioja.json?x=1')?.nombre).toBe('La Rioja');
    for (const u of ['/data/ocupados-sector/espana.json', '/data/ocupados-sector/ceuta.json', '/data/ocupados-sector/andalucia.jsonx', '/x/data/ocupados-sector/andalucia.json', '/data/ocupados-sector/Andalucia.json', '/data/ocupados-sector/.json', undefined]) {
      expect(comunidadDeUrl(u)).toBeUndefined();
    }
  });
});

describe('serveOcupadosTerritorio', () => {
  it('crea una caché por comunidad en su primer uso, con la vigencia común', () => {
    const t = createOcupadosTerritorios(5);
    const a = cacheDe(t, 'andalucia');
    expect(cacheDe(t, 'andalucia')).toBe(a);
    expect(cacheDe(t, 'galicia')).not.toBe(a);
    expect([...t.caches.keys()]).toEqual(['andalucia', 'galicia']);
    expect(t.ttlMs).toBe(5);
    expect(createOcupadosTerritorios().ttlMs).toBe(3_600_000);
    expect(createOcupadosTerritorios().clock).toBeUndefined();
  });
  it('sirve los datos de la comunidad con su estado y los guarda en su caché', async () => {
    const fake = fakeCcaaMcp();
    const t = createOcupadosTerritorios();
    const { res, out } = fakeRes();
    await serveOcupadosTerritorio({ url: 'u', fetcher: fake.fetcher }, t, andalucia, res);
    expect(out.status).toBe(200);
    expect(String(out.headers?.['x-ipc-estado'])).toContain('"fallo":false');
    expect((JSON.parse(String(out.body)) as { territorio: string }).territorio).toBe('Andalucía');
    await serveOcupadosTerritorio({ url: 'u', fetcher: fake.fetcher }, t, andalucia, fakeRes().res);
    expect(fake.methods.filter((m) => m === 'initialize')).toHaveLength(1);
  });
  it('con la vigencia caducada vuelve a consultar el MCP y, si falla, da los datos buenos marcados', async () => {
    let ahora = 0;
    const t = createOcupadosTerritorios(2000, () => ahora);
    const fake = fakeCcaaMcp();
    await serveOcupadosTerritorio({ url: 'u', fetcher: fake.fetcher }, t, andalucia, fakeRes().res);
    ahora = 2500;
    await serveOcupadosTerritorio({ url: 'u', fetcher: fake.fetcher }, t, andalucia, fakeRes().res);
    expect(fake.methods.filter((m) => m === 'initialize')).toHaveLength(2);
    ahora = 5000;
    const { res, out } = fakeRes();
    await serveOcupadosTerritorio({ url: 'u', fetcher: () => Promise.reject(new Error('caído')) }, t, andalucia, res);
    expect(out.status).toBe(200);
    expect(String(out.headers?.['x-ipc-estado'])).toContain('"fallo":true');
  });
  it('503 si el MCP falla sin datos anteriores de esa comunidad', async () => {
    const t = createOcupadosTerritorios();
    await serveOcupadosTerritorio({ url: 'u', fetcher: fakeCcaaMcp().fetcher }, t, andalucia, fakeRes().res);
    const { res, out } = fakeRes();
    const galicia = comunidadDe('galicia') as NonNullable<ReturnType<typeof comunidadDe>>;
    await serveOcupadosTerritorio({ url: 'u', fetcher: () => Promise.reject(new Error('caído')) }, t, galicia, res);
    expect(out.status).toBe(503);
    expect(out.body).toBe('Datos no disponibles');
  });
});
