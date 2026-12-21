import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';

const m = (o: Record<number, number>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
const data = chartData(m({ 2020: 100, 2021: 102, 2022: 110 }), m({ 2020: 100, 2021: 101, 2022: 103 }));
const home = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

describe('enlace a «serie»', () => {
  it('la web publicada lo lleva una vez, relativo y con su marca de prueba', () => {
    expect(home.split('data-testid="serie-doc-enlace"')).toHaveLength(2);
    expect(home).toContain('<a href="serie.html" data-testid="serie-doc-enlace">');
  });
  it('la portada del gráfico no cambia: no lleva el enlace', () => {
    const html = renderChart(data ?? (undefined as never), '<S/>');
    expect(html).not.toContain('serie.html');
  });
});
