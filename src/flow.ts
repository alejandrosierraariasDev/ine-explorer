import type { McpOptions } from './mcp.js';
import { notNull } from './mcp.js';
import { yearLevels } from './ipc-level.js';
import type { YearMap } from './points.js';
import { buildSource, type DataEntry, type SeriesSource } from './source.js';
import { operationIds, PLANS, pickTables, step1, step2, step3, step4, step5, tvFor, valueRequests } from './steps.js';

export interface SeriesResult {
  years: YearMap;
  source: SeriesSource;
}

/** Las dos series en una sesión ya abierta, con las 5 llamadas del MCP en orden. */
export async function fetchSeries(opts: McpOptions): Promise<{ ipc: SeriesResult; salarios: SeriesResult }> {
  const ids = operationIds(await step1(opts));
  const tables = pickTables(await step2(opts, ids), ids);
  const groups = await step3(opts, tables);
  const values = await step4(opts, valueRequests(tables, groups));
  const tvs = tables.map((t) => tvFor(String(t.Id), groups, values));
  const data = await step5(opts, tables, tvs);
  const [ipc, salarios] = PLANS.map((plan, i) => {
    const id = String(notNull(tables[i]).Id);
    const entry = notNull(data.results.find((r) => (r as DataEntry).table_id === id) ?? data.results[i]) as DataEntry;
    return {
      years: yearLevels(entry.results[0]),
      source: buildSource(plan.key, entry, groups, values, tables[i]?.Ultima_Modificacion),
    };
  }) as [SeriesResult, SeriesResult];
  return { ipc, salarios };
}
