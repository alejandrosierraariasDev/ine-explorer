import { describe, expect, it } from 'vitest';
import { renderSources } from './chart.render.js';
import { fetchSeriesWithSource, nameOf, SERIES, tableUrlOf } from './mcp.js';
import { buildPage } from './server.js';
import { fakeMcp, multiSeries } from '../tests/fake.js';

describe('nameOf / tableUrlOf', () => {
  it('reads the name and falls back to empty', () => {
    expect(nameOf({ name: 'x' })).toBe('x');
    expect(nameOf({ Nombre: 3 })).toBe('');
    expect(nameOf(undefined)).toBe('');
  });
  it('keeps ine.es urls and builds one otherwise', () => {
    expect(tableUrlOf({ Url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=1' }, '1')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=1');
    expect(tableUrlOf({ url: 'https://evil.com/ine.es' }, '7')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=7');
    expect(tableUrlOf({ url: 'https://evil.com/' }, '7')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=7');
    expect(tableUrlOf({ url: 'http://ine.es' }, '7')).toBe('http://ine.es');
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
    expect(r.source.filters).toHaveLength(1);
    expect(r.map.size).toBeGreaterThan(0);
  });
});

describe('renderSources', () => {
  const data = { years: [2020, 2021], series: [{ name: 'IPC', values: [100, 101] }, { name: 'Salarios', values: [100, 102] }] };
  const src = (t: string) => ({ operation: 'Op <' + t, table: t, tableUrl: 'https://www.ine.es/x?a="1"', filters: [{ group: 'G', value: 'V' }] });
  it('renders each series with its own data', () => {
    const html = renderSources(data, [src('A'), src('B')]);
    expect(html).toContain('Op &lt;A');
    expect(html).toContain('>A</a>');
    expect(html).toContain('<li>G: V</li>');
    expect(html).toContain('href="https://www.ine.es/x?a=&quot;1&quot;"');
    expect(html.match(/<dd class="source-last">2021</g)).toHaveLength(2);
    expect(html.indexOf('>A</a>')).toBeLessThan(html.indexOf('>B</a>'));
  });
  it('skips missing sources and empty years', () => {
    expect(renderSources(data, [src('A')])).not.toContain('Salarios');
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
});
