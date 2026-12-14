import { describe, expect, it } from 'vitest';
import { fakeMcp } from '../tests/fake.js';
import { chartData } from './chart.js';
import { renderChart } from './chart.render.js';
import { fetchSeries } from './flow.js';
import { buildPage, htmlOf } from './server.js';
import { connect } from './session.js';

/**
 * Base B medida en 8723c6f (antes de FACT-19) con los mismos datos fijos (tests/fixtures, fecha 2026-12-01):
 * bytes UTF-8 de htmlOf(buildPage(...)) y de renderChart(chartData(ipc, salarios)) sin fuentes,
 * empaquetando src/ de ese commit con esbuild y ejecutándolo con node.
 */
const BASE_PAGE_BYTES = 8972;
const BASE_CHART_BYTES = 4329;
const BUDGET = 1.1;
const NOW = new Date('2026-12-01T00:00:00Z');
const opts = (): { url: string; fetcher: ReturnType<typeof fakeMcp>['fetcher'] } => ({ url: 'http://mcp.test/mcp', fetcher: fakeMcp().fetcher });

describe('presupuesto de bytes de la portada (≤ 1,10 × B)', () => {
  it('la portada servida no supera 1,10 × la base', async () => {
    const page = await buildPage(opts(), NOW);
    expect(page.chart).toContain('<svg');
    expect(htmlOf(page).length).toBeLessThanOrEqual(Math.floor(BUDGET * BASE_PAGE_BYTES));
  });
  it('el gráfico no supera 1,10 × la base', async () => {
    const { ipc, salarios } = await fetchSeries(await connect(opts()));
    const data = chartData(ipc.years, salarios.years);
    expect(data).toBeDefined();
    const bytes = Buffer.byteLength(renderChart(data!), 'utf8');
    expect(bytes).toBeGreaterThan(BASE_CHART_BYTES / 2);
    expect(bytes).toBeLessThanOrEqual(Math.floor(BUDGET * BASE_CHART_BYTES));
  });
});
