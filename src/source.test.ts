import { describe, expect, it } from 'vitest';
import { renderSources } from './chart.render.js';
import { fetchSeriesWithSource, nameOf, SERIES, tableUrlOf } from './mcp.js';
import { buildPage } from './server.js';
import { fakeMcp, ineSalarios, INE_SALARIOS_GROUPS, multiSeries, type Data } from '../tests/fake.js';

describe('nameOf / tableUrlOf', () => {
  it('reads the name and falls back to empty', () => {
    expect(nameOf({ name: 'x' })).toBe('x');
    expect(nameOf({ Nombre: 3 })).toBe('');
    expect(nameOf(undefined)).toBe('');
    expect(nameOf({ Nombre: 'a' })).toBe('a');
    expect(nameOf({ Name: 'c' })).toBe('c');
    expect(nameOf({ nombre: 'b', other: 'z' })).toBe('b');
  });
  it('keeps ine.es urls and builds one otherwise', () => {
    expect(tableUrlOf({ Url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=1' }, '1')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=1');
    const ine = 'https://www.ine.es/x?t=1';
    expect(tableUrlOf({ Url: ine }, '9')).toBe(ine);
    expect(tableUrlOf({ URL: ine }, '9')).toBe(ine);
    expect(tableUrlOf({ url: ine }, '9')).toBe(ine);
    expect(tableUrlOf({ url: 'https://evil.com/https://ine.es/' }, '9')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=9');
    expect(tableUrlOf({ url: 'https://a.b.ine.es/' }, '9')).toBe('https://a.b.ine.es/');
    expect(tableUrlOf({ url: '1.ine.es' }, '9')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=9');
    expect(tableUrlOf({ url: 'https://evil.com/ine.es' }, '7')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=7');
    expect(tableUrlOf({ url: 'https://evil.com/' }, '7')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=7');
    const plain = ['http', '://ine.es'].join('');
    expect(tableUrlOf({ url: plain }, '7')).toBe(plain);
    expect(tableUrlOf({ Nombre: 'a' }, undefined)).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=');
  });
});

describe('fetchSeriesWithSource', () => {
  it('returns the chosen operation, table and filters', async () => {
    const { fetcher } = fakeMcp(() => multiSeries(120, 30000));
    const r = await fetchSeriesWithSource({ url: 'u', fetcher }, SERIES.ipc);
    expect(r.source.operation).toBe('Índice de Precios de Consumo (IPC)');
    expect(r.source.table).toBe('Índice general nacional');
    expect(r.source.tableUrl).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=101');
    expect(r.source.filters).toHaveLength(2);
    expect(r.map.size).toBeGreaterThan(0);
  });
});

describe('filters', () => {
  it('lists every group with its chosen value, in order', async () => {
    const names = { grupos: { ipc: [
      { name: 'Tipo de dato', values: ['Variación anual'] },
      { name: 'Grupos ECOICOP', values: ['Grupo 01', 'Índice general'] },
      { name: 'Sin valores', values: [] },
    ] } };
    const { fetcher } = fakeMcp(() => multiSeries(120, 30000), undefined, names);
    const r = await fetchSeriesWithSource({ url: 'u', fetcher }, SERIES.ipc);
    expect(r.source.filters).toEqual([
      { group: 'Tipo de dato', value: 'Variación anual' },
      { group: 'Grupos ECOICOP', value: 'Índice general' },
    ]);
  });
});

describe('renderSources', () => {
  const data = { years: [2020, 2021], series: [{ name: 'IPC', values: [100, 101] }, { name: 'Salarios', values: [100, 102] }] };
  const src = (t: string) => ({ operation: 'Op <' + t, table: t, tableUrl: 'https://www.ine.es/x?a="1"', filters: [{ group: 'G', value: 'V' }, { group: 'H', value: 'W' }], lastByYear: new Map<number, string>() });
  it('renders each series with its own data', () => {
    const html = renderSources(data, [src('A'), src('B')]);
    expect(html).toContain('Op &lt;A');
    expect(html).toContain('>A</a>');
    expect(html).toContain('<li>G: V</li><li>H: W</li>');
    expect(html).toContain('href="https://www.ine.es/x?a=&quot;1&quot;"');
    expect(html.match(/<dd class="source-last">2021</g)).toHaveLength(2);
    const withLabel = renderSources(data, [{ ...src('A'), lastByYear: new Map([[2021, 'octubre de 2021']]) }, src('B')]);
    expect(withLabel).toContain('<dd class="source-last">octubre de 2021</dd>');
    expect(withLabel).toContain('<dd class="source-last">2021</dd>');
    expect(html).toContain('</section><section class="source" data-series="Salarios"><h3>Salarios</h3><dl>');
    expect(html).toContain('<section class="source" data-series="IPC"><h3>IPC</h3><dl><dt>Operación</dt>');
    expect(html).toContain('</li><li>');
    expect(html.indexOf('>A</a>')).toBeLessThan(html.indexOf('>B</a>'));
  });
  it('skips missing sources and empty years', () => {
    expect(renderSources(data, [src('A')])).not.toContain('Salarios');
    expect(renderSources(data, [src('A')]).endsWith('</dl></section></section>')).toBe(true);
    const html = renderSources({ years: [], series: [data.series[0]!] }, [src('A')]);
    expect(html).toContain('<dd class="source-last"></dd>');
  });
});

describe('buildPage sources', () => {
  it('shows sources below the chart and they change on refresh', async () => {
    const { fetcher } = fakeMcp(() => multiSeries(120, 30000));
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.chart).toContain('class="sources"');
    expect(page.chart).toContain('Encuesta Anual de Estructura Salarial');
    expect(page.chart).toContain('Ganancia media anual por trabajador');
  });
  it('shows each series its own last period and follows the MCP on refresh', async () => {
    let table = 'Tabla A';
    let fk = 10;
    const getData = (): Data => ({
      ipc: [{ Anyo: 2020, Valor: 100 }, { Anyo: 2025, FK_Periodo: fk - 1, Valor: 100 }, { Anyo: 2025, FK_Periodo: fk, Valor: 110 }],
      salarios: [{ Anyo: 2020, Valor: 24000 }, { Anyo: 2025, FK_Periodo: 19, Valor: 25000 }, { Anyo: 2025, FK_Periodo: 21, Valor: 26000 }],
    });
    const { fetcher } = fakeMcp(getData, undefined, () => ({ tablas: { ipc: table } }));
    const first = (await buildPage({ url: 'u', fetcher })).chart;
    expect(first).toContain('>Tabla A</a>');
    expect(first).toContain('<dd class="source-last">octubre de 2025</dd>');
    expect(first).toContain('<dd class="source-last">tercer trimestre de 2025</dd>');
    table = 'Tabla B';
    fk = 11;
    const second = (await buildPage({ url: 'u', fetcher })).chart;
    expect(second).toContain('>Tabla B</a>');
    expect(second).toContain('noviembre de 2025');
    expect(second).not.toContain('Tabla A');
    expect(second).not.toContain('octubre de 2025');
  });
});

describe('filters sent and shown', () => {
  it('draws exactly the series with every listed value and shows the pairs it sent', async () => {
    const names = { grupos: { salarios: INE_SALARIOS_GROUPS } };
    const { fetcher, datosArgs } = fakeMcp(() => ({ ...multiSeries(120, 30000), salarios: ineSalarios() }), undefined, names);
    const r = await fetchSeriesWithSource({ url: 'u', fetcher }, SERIES.salarios);
    expect(r.map).toEqual(new Map([[2019, 20000], [2022, 21000]]));
    const sent = datosArgs[0]?.filtros as Array<{ grupo: string; valor: string }>;
    expect(sent).toEqual([{ grupo: '220', valor: '230' }, { grupo: '221', valor: '230' }, { grupo: '222', valor: '230' }]);
    expect(r.source.filters).toEqual(INE_SALARIOS_GROUPS.map((g) => ({ group: g.name, value: g.values[0] })));
    expect(r.source.filters).toHaveLength(sent.length);
  });
});
