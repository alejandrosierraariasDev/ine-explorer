/**
 * Cuadrícula de calor de la tasa de paro (INE, EPA) por comunidad autónoma y trimestre, en la página «Relaciones».
 * Lee solo la consulta «comparar territorios» (data/comparar/paro-ccaa.json, ver public/data/README.md) y dibuja con
 * ella las 19 filas (17 comunidades, Ceuta y Melilla) y los 12 últimos trimestres, con su leyenda de mínimo y máximo.
 * Reutiliza los componentes del gráfico de «Relaciones» (tarjeta, ejes, fuente y tokens).
 *
 * Cada función es autocontenida (solo usa otras funciones de esta lista): HEAT_SCRIPT las publica tal cual.
 */

export interface HeatRow {
  nombre: string;
  valores: Array<number | undefined>;
}

export interface HeatGrid {
  periodos: string[];
  filas: HeatRow[];
  min: number;
  max: number;
}

/** Lo que se usa de un elemento de la página. */
export interface HeatNodo {
  innerHTML: string;
}

export interface HeatDoc {
  getElementById(id: string): HeatNodo | null;
}

/** ¿Es un trimestre AAAATn (T1–T4)? */
export function isQuarter(p: unknown): p is string {
  return typeof p === 'string' && /^\d{4}T[1-4]$/.test(p);
}

/** Texto seguro para ir dentro de un atributo o de un elemento. */
export function heatEsc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Los `n` trimestres más recientes que traen los territorios, del más antiguo al más reciente. */
export function lastQuarters(territorios: Array<{ datos: Array<{ periodo: unknown }> }>, n: number): string[] {
  const all = new Set<string>();
  for (const t of territorios) for (const d of t.datos) if (isQuarter(d.periodo)) all.add(d.periodo);
  return [...all].sort().slice(-n);
}

/** Respuesta de «comparar territorios» → filas por territorio y trimestres mostrados, con el mínimo y el máximo mostrados. */
export function heatGrid(data: unknown, n = 12): HeatGrid {
  const list = (data as { territorios?: unknown } | null)?.territorios;
  if (!Array.isArray(list) || list.length === 0) throw new Error('La respuesta no trae territorios');
  const terr = list.map((t) => ({ nombre: String((t as { nombre?: unknown }).nombre), datos: Array.isArray((t as { datos?: unknown }).datos) ? ((t as { datos: Array<{ periodo: unknown; valor: unknown }> }).datos) : [] }));
  const periodos = lastQuarters(terr, n);
  const filas = terr.map((t) => ({
    nombre: t.nombre,
    valores: periodos.map((p) => {
      const v = t.datos.find((d) => d.periodo === p)?.valor;
      return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    }),
  }));
  const shown = filas.flatMap((f) => f.valores.filter((v): v is number => v !== undefined));
  if (shown.length === 0) throw new Error('La respuesta no trae tasas de paro');
  return { periodos, filas, min: Math.min(...shown), max: Math.max(...shown) };
}

/** Color de una tasa: de menos a más intensidad del color de la serie según su posición entre el mínimo y el máximo. */
export function heatColor(v: number, min: number, max: number): string {
  const pct = max === min ? 50 : Math.round(10 + ((v - min) / (max - min)) * 80);
  return `color-mix(in srgb, var(--color-series-ipc) ${pct}%, var(--color-surface))`;
}

/** Valor con punto decimal y %: «12.34 %». */
export function heatValue(v: number): string {
  return `${v} %`;
}

/** Una celda: territorio, trimestre (AAAATn) y tasa (número con punto decimal). */
export function heatCell(nombre: string, periodo: string, v: number | undefined, min: number, max: number): string {
  const name = heatEsc(nombre);
  const style = v === undefined ? '' : ` style="background:${heatColor(v, min, max)}"`;
  const title = `${name}, ${periodo}: ${v === undefined ? 'sin dato' : heatValue(v)}`;
  return `<span class="heat-cell" data-testid="heatmap-cell" data-territory="${name}" data-period="${periodo}" data-value="${v === undefined ? '' : v}" title="${title}"${style}></span>`;
}

/** Una fila: el nombre del territorio y sus celdas. */
export function heatRow(f: HeatRow, g: HeatGrid): string {
  const cells = f.valores.map((v, i) => heatCell(f.nombre, g.periodos[i] as string, v, g.min, g.max)).join('');
  return `<div class="heat-row" data-testid="heatmap-row"><span class="heat-label" title="${heatEsc(f.nombre)}">${heatEsc(f.nombre)}</span>${cells}</div>`;
}

/** Cabecera de columnas: el año en cada primer trimestre; el resto, vacío (cada una lleva su trimestre completo). */
export function heatHead(periodos: string[]): string {
  const cols = periodos.map((p) => `<span class="heat-col" title="${p}">${p.endsWith('T1') ? p.slice(0, 4) : ''}</span>`).join('');
  return `<div class="heat-head" aria-hidden="true"><span></span>${cols}</div>`;
}

/** La cuadrícula completa. */
export function heatHtml(g: HeatGrid): string {
  const desc = `Tasa de paro por comunidad autónoma, del ${g.periodos[0] as string} al ${g.periodos[g.periodos.length - 1] as string}`;
  return `<div class="heat-grid" data-testid="heatmap" role="img" aria-label="${desc}">${heatHead(g.periodos)}${g.filas.map((f) => heatRow(f, g)).join('')}</div>`;
}

/** Leyenda: el mínimo y el máximo de lo mostrado, con una rampa de color entre ambos. */
export function heatLegend(g: HeatGrid): string {
  return (
    '<div class="heat-legend" data-testid="heatmap-legend">' +
    `<span data-testid="heatmap-legend-min">${heatValue(g.min)}</span>` +
    '<span class="heat-ramp" aria-hidden="true"></span>' +
    `<span data-testid="heatmap-legend-max">${heatValue(g.max)}</span></div>`
  );
}

/** Pide la consulta «comparar territorios» (`url`, relativa a la página) y pinta la cuadrícula y su leyenda; si falla, lo dice. */
export async function mountHeatmap(doc: HeatDoc, load: (url: string) => Promise<unknown>, url = 'data/comparar/paro-ccaa.json'): Promise<void> {
  const grid = doc.getElementById('heat-grid');
  const legend = doc.getElementById('heat-legend');
  if (grid === null || legend === null) return;
  try {
    const g = heatGrid(await load(url));
    grid.innerHTML = heatHtml(g);
    legend.innerHTML = heatLegend(g);
  } catch {
    grid.innerHTML = '<p class="notice">No se han podido cargar los datos de la tasa de paro. Vuelve a intentarlo más tarde.</p>';
    legend.innerHTML = '';
  }
}

export const HEAT_FUNCTIONS = [isQuarter, heatEsc, lastQuarters, heatGrid, heatColor, heatValue, heatCell, heatRow, heatHead, heatHtml, heatLegend, mountHeatmap];

/** Lector de ficheros del mismo sitio (no toca el estado del IPC). */
export const HEAT_LOADER = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})}";

export const HEAT_SCRIPT_PATH = '/relaciones-calor.js';
