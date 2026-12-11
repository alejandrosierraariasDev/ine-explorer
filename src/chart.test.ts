import { describe, expect, it } from 'vitest';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';
import { renderPage } from './render.js';

const m = (o: Record<number, number>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
const ipc = m({ 2019: 102, 2020: 104, 2021: 105.5, 2022: 114.4, 2023: 120 });
const sal = m({ 2020: 24000, 2021: 24500, 2022: 25200, 2023: 26400, 2024: 27000 });

describe('chartData', () => {
  it('uses common years and base 100', () => {
    const d = chartData(ipc, sal);
    expect(d?.years).toEqual([2020, 2021, 2022, 2023]);
    expect(d?.series.map((s) => s.name)).toEqual(['IPC', 'salarios']);
    const [i, s] = d?.series ?? [];
    expect(i?.values[0]).toBe(100);
    expect(s?.values[0]).toBe(100);
  });
  it('computes the base 100 values', () => {
    const [i, s] = chartData(ipc, sal)?.series ?? [];
    expect(i?.values[1]).toBeCloseTo(101.4, 1);
    expect(i?.values[3]).toBeCloseTo(115.4, 1);
    expect(s?.values[1]).toBeCloseTo(102.1, 1);
    expect(s?.values[2]).toBeCloseTo(105, 1);
    expect(s?.values[3]).toBeCloseTo(110, 1);
  });
  it('sorts years', () => {
    expect(chartData(m({ 2022: 2, 2021: 1 }), m({ 2021: 1, 2022: 2 }))?.years).toEqual([2021, 2022]);
  });
  it('undefined without common years or zero base', () => {
    expect(chartData(m({ 2020: 1 }), m({ 2021: 1 }))).toBeUndefined();
    expect(chartData(m({ 2020: 0 }), m({ 2020: 1 }))).toBeUndefined();
    expect(chartData(m({ 2020: 1 }), m({ 2020: 0 }))).toBeUndefined();
  });
});

describe('renderChart', () => {
  const html = renderChart(chartData(ipc, sal)!);
  it('has points with data attributes and titles', () => {
    expect(html.match(/class="point"/g)).toHaveLength(8);
    expect(html).toContain('data-series="IPC" data-year="2021" data-value="101.4"');
    expect(html).toContain('data-series="salarios" data-year="2023" data-value="110.0"');
    expect(html).toContain('<title>IPC 2021: 101,4</title>');
    expect(html).toContain('>salarios</text>');
    expect(html).toContain('>2023</text>');
    expect(html).toContain('base 100 en 2020');
    expect(html).not.toContain('2019');
    expect(html).not.toContain('2024');
  });
  it('draws lines with distinct colors', () => {
    expect(html.match(/<polyline/g)).toHaveLength(2);
    expect(html).toContain('stroke="#1f5fbf"');
    expect(html).toContain('stroke="#b34700"');
  });
  it('handles a single year and a flat range', () => {
    const one = renderChart({ years: [2020], series: [{ name: 'a<b', values: [100] }, { name: 'b', values: [100] }] });
    expect(one).toContain('cx="335.0"');
    expect(one).toContain('a&lt;b');
    expect(one).toContain('cy="140.0"');
  });
  it('page includes the chart', () => {
    expect(renderPage('f', html)).toContain('<svg');
    expect(renderPage('f')).not.toContain('<svg');
  });
});

describe('renderChart single year', () => {
  it('centres a lone point', () => {
    const html = renderChart({ years: [2020], series: [{ name: 'IPC', values: [100] }, { name: 'salarios', values: [100] }] });
    expect(html).toContain('data-year="2020"');
    expect(html).toContain('cx="335.0"');
  });
});
