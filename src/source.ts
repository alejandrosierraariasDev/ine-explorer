import { describePeriod, latest, type Period } from './period.js';
import type { Obs } from './points.js';
import type { GroupsResp, ValuesResp } from './steps.js';

export interface Filter {
  group: string;
  value: string;
}

export interface SeriesSource {
  series: string;
  operation: string;
  table: string;
  url: string;
  filters: Filter[];
  period?: Period;
  updated?: string;
}

export interface DataEntry {
  table_id: string;
  source: {
    operation: { name: string };
    table: { name: string; url: string };
    applied_filters: string[];
  };
  results: Array<{ Data: Obs[] }>;
}

/** Filtros «FK:Id» → nombre del grupo (paso 3) y del valor (paso 4) de esa misma tabla. */
export function resolveFilters(entry: DataEntry, groups: GroupsResp, values: ValuesResp): Filter[] {
  const vars = groups.results_by_table.find((t) => t.table_id === entry.table_id)?.selected_variables ?? [];
  const out: Filter[] = [];
  for (const f of entry.source.applied_filters) {
    const [fk, id] = f.split(':');
    for (const r of values.results.filter((x) => x.table_id === entry.table_id)) {
      const v = r.selected_values.find((s) => String(s.FK_Variable) === fk && String(s.Id) === id);
      const g = vars.find((x) => String(x.Id) === r.group_id);
      if (v !== undefined && g !== undefined) out.push({ group: g.Nombre, value: v.Nombre });
    }
  }
  return out;
}

export function buildSource(series: string, entry: DataEntry, groups: GroupsResp, values: ValuesResp): SeriesSource {
  const last = latest(entry.results[0]?.Data ?? []);
  const { operation, table } = entry.source;
  return {
    series,
    operation: operation.name,
    table: table.name,
    url: table.url,
    filters: resolveFilters(entry, groups, values),
    period: last === undefined ? undefined : describePeriod(last),
    updated: last?.Fecha,
  };
}
