import { describe, expect, it } from 'vitest';
import { chartData } from './chart.js';
import { renderChart, SERIE_DOC_LINK } from './chart.render.js';

const m = (o: Record<number, number>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
const data = chartData(m({ 2020: 100, 2021: 102, 2022: 110 }), m({ 2020: 100, 2021: 101, 2022: 103 }));

describe('enlace a «serie» en el gráfico', () => {
  it('es relativo y lleva su marca de prueba', () => {
    expect(SERIE_DOC_LINK).toContain('href="serie.html"');
    expect(SERIE_DOC_LINK).toContain('data-testid="serie-doc-enlace"');
  });
  it('sale una sola vez, entre las fichas y el script', () => {
    const html = renderChart(data ?? (undefined as never), '<S/>');
    expect(html.split('data-testid="serie-doc-enlace"')).toHaveLength(2);
    expect(html.indexOf('<S/>')).toBeLessThan(html.indexOf(SERIE_DOC_LINK));
    expect(html.indexOf(SERIE_DOC_LINK)).toBeGreaterThan(html.indexOf('</table>'));
    expect(html.indexOf(SERIE_DOC_LINK)).toBeLessThan(html.indexOf('<script>'));
  });
});
