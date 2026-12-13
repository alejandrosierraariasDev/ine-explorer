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
}

type Rec = Record<string, unknown>;

const isRec = (x: unknown): x is Rec => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown): string => (typeof x === 'string' || typeof x === 'number' ? String(x) : '');

/** Primer objeto con la clave indicada, buscando en profundidad. */
export function findKey(x: unknown, key: string): unknown {
  if (Array.isArray(x)) return x.map((i) => findKey(i, key)).find((v) => v !== undefined);
  if (!isRec(x)) return undefined;
  if (key in x) return x[key];
  return Object.values(x)
    .map((v) => findKey(v, key))
    .find((v) => v !== undefined);
}

/** Todos los objetos (a cualquier profundidad) que cumplen el predicado. */
export function collectRecs(x: unknown, pred: (r: Rec) => boolean, out: Rec[] = []): Rec[] {
  if (Array.isArray(x)) x.forEach((i) => collectRecs(i, pred, out));
  else if (isRec(x)) {
    if (pred(x)) out.push(x);
    Object.values(x).forEach((v) => collectRecs(v, pred, out));
  }
  return out;
}

export function nameOf(rec: unknown): string {
  return isRec(rec) ? str(rec.Nombre ?? rec.name ?? rec.nombre) : '';
}

export function idStr(rec: unknown): string {
  return isRec(rec) ? str(rec.Id ?? rec.id ?? rec.Codigo ?? rec.codigo) : '';
}

export function findById(list: unknown, id: string | undefined): unknown {
  if (id === undefined) return undefined;
  const hits = collectRecs(list, (r) => idStr(r) === id && nameOf(r) !== '');
  return hits[0];
}

export function tableUrl(tableId: string | undefined): string {
  return tableId === undefined ? '' : `https://www.ine.es/jaxiT3/Tabla.htm?t=${encodeURIComponent(tableId)}`;
}

/** Filtros «FK:Id» resueltos con los nombres de grupo y valor devueltos por el MCP. */
export function resolveFilters(applied: unknown, groups: unknown, values: unknown): Filter[] {
  if (!Array.isArray(applied)) return [];
  const entries = collectRecs(values, (r) => 'group_id' in r && Array.isArray(r.selected_values));
  const out: Filter[] = [];
  for (const f of applied) {
    const [fk, id] = String(f).split(':');
    for (const e of entries) {
      const v = (e.selected_values as unknown[]).find(
        (s) => isRec(s) && str(s.FK_Variable) === fk && str(s.Id) === id,
      );
      if (v !== undefined) out.push({ group: nameOf(findById(groups, str(e.group_id))), value: nameOf(v) });
    }
  }
  return out;
}

export interface SourceInput {
  series: string;
  data: unknown;
  operations: unknown;
  tables: unknown;
  groups: unknown;
  values: unknown;
  ids: { operacion?: string; tabla?: string; grupo?: string; valor?: string };
}

export function buildSource(i: SourceInput): SeriesSource {
  const src = findKey(i.data, 'source');
  const op = isRec(src) ? src.operation : undefined;
  const tb = isRec(src) ? src.table : undefined;
  const filters = resolveFilters(findKey(i.data, 'applied_filters'), i.groups, i.values);
  const fallback: Filter = {
    group: nameOf(findById(i.groups, i.ids.grupo)),
    value: nameOf(findById(i.values, i.ids.valor)),
  };
  return {
    series: i.series,
    operation: nameOf(op) || nameOf(findById(i.operations, i.ids.operacion)),
    table: nameOf(tb) || nameOf(findById(i.tables, i.ids.tabla)),
    url: (isRec(tb) ? str(tb.url) : '') || tableUrl(i.ids.tabla),
    filters: filters.length > 0 ? filters : fallback.group || fallback.value ? [fallback] : [],
  };
}
