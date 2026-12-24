import type { YearMap } from './points.js';

export interface ChartSeries {
  name: string;
  values: number[];
}

export interface ChartData {
  years: number[];
  series: ChartSeries[];
}

/** Años comunes de ambas series, con cada una en base 100 en el primer año común. */
export function chartData(ipc: YearMap, salarios: YearMap): ChartData | undefined {
  const years = [...ipc.keys()].filter((y) => salarios.has(y)).sort((a, b) => a - b);
  const first = years[0];
  if (first === undefined) return undefined;
  const base = (m: YearMap, name: string): ChartSeries => {
    const b = Number(m.get(first));
    return { name, values: years.map((y) => (Number(m.get(y)) / b) * 100) };
  };
  const series = [base(ipc, 'IPC'), base(salarios, 'Salarios')];
  if (series.some((s) => s.values.some((v) => !Number.isFinite(v)))) return undefined;
  return { years, series };
}

/*
 * Piezas comunes de los gráficos que se dibujan en el navegador (gráfico de líneas del IPC y dispersión de «Relaciones»):
 * geometría, marcas de los ejes y cifras. Cada función es autocontenida (solo usa otras funciones de este módulo), porque
 * los scripts de las páginas (`scriptOf`) las publican tal cual, con su propio texto.
 */

/** Una cifra decimal con coma, sin «-0,0» (toFixed escribe el -0 como «0.0»). */
export function decimal(v: number): string {
  return (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
}

/** Paso «redondo» (1, 2 o 5 por una potencia de 10) para unas 4 divisiones del rango. */
export function niceStep(span: number): number {
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return Math.min(...[1, 2, 5, 10].filter((s) => s * pow >= raw)) * pow;
}

/** Marcas «redondas» (paso de `niceStep`) que cubren el rango [lo, hi]. */
export function ticksIn(lo: number, hi: number): number[] {
  const step = niceStep(hi - lo || 1);
  const min = Math.floor(lo / step) * step;
  const count = Math.max(1, Math.ceil(hi / step) - Math.floor(lo / step));
  return Array.from({ length: count + 1 }, (_, i) => Number((min + i * step).toFixed(6)));
}

/** Marcas del eje Y: siempre incluyen el 0 y cubren todos los valores. */
export function yTicks(values: number[]): number[] {
  return ticksIn(Math.min(0, ...values), Math.max(0, ...values));
}

/** Geometría del gráfico para un ancho de `w` px: 1 unidad del SVG es 1 px de pantalla. */
export function frame(w: number): { w: number; h: number; l: number; r: number; t: number; b: number } {
  return { w, h: Math.round(Math.min(360, Math.max(240, w * 0.5))), l: 48, r: 88, t: 32, b: 32 };
}

/** Etiqueta de una marca del eje Y: «-2,5 %», «10 %». */
export function tickText(t: number): string {
  return `${String(t).replace('.', ',')} %`;
}

/** Cifra en euros, sin decimales y con separador de miles: «12 346 €». */
export function eurosText(v: number): string {
  const r = Math.round(v);
  const digits = String(Math.abs(r));
  const groups: string[] = [];
  for (let end = digits.length; end > 0; end -= 3) groups.unshift(digits.slice(Math.max(0, end - 3), end));
  return `${r < 0 ? '-' : ''}${groups.join('\u00a0')} €`;
}

/** Coordenada con un decimal como mucho y sin «.0» sobrante. */
export function n1(v: number): string {
  return String(Number(v.toFixed(1)));
}

/*
 * Componente de dispersión del sistema de gráficos (FACT-62): renta neta media por persona frente a tasa de paro, un
 * punto por territorio, con la misma geometría (`frame`), marcas (`ticksIn`, `yTicks`) y cifras (`n1`, `decimal`,
 * `tickText`, `eurosText`) que el gráfico de líneas. Sus datos son los de la respuesta de «cruce».
 */

/** Un territorio de la respuesta de «cruce». */
export interface Territorio {
  codigo: string;
  nombre: string;
  valor_a: number;
  valor_b: number;
}

/** Lo que el gráfico usa de la respuesta de «cruce». */
export interface CruceDatos {
  periodo: string;
  territorios: Territorio[];
}

/** ¿Es un territorio con nombre y los dos valores numéricos? */
export function isTerritorio(t: unknown): t is Territorio {
  if (typeof t !== 'object' || t === null) return false;
  const { codigo, nombre, valor_a, valor_b } = t as Record<string, unknown>;
  return typeof codigo === 'string' && typeof nombre === 'string' && Number.isFinite(valor_a) && Number.isFinite(valor_b);
}

/** Respuesta de «cruce» → periodo y territorios (cada uno una sola vez); lanza si no trae ninguno. */
export function cruceDatos(data: unknown): CruceDatos {
  const { periodo, territorios } = (data ?? {}) as { periodo?: unknown; territorios?: unknown };
  if (typeof periodo !== 'string' || !Array.isArray(territorios)) throw new Error('La respuesta de cruce no es válida');
  const vistos = new Set<string>();
  const lista = territorios.filter(isTerritorio).filter((t) => !vistos.has(t.codigo) && vistos.add(t.codigo));
  if (lista.length === 0) throw new Error('La respuesta de cruce no trae territorios');
  return { periodo, territorios: lista };
}

/** Nombre del punto con sus dos valores: «Aragón: 16 717 €, 8,1 %». */
export function puntoTitulo(t: Territorio): string {
  return `${t.nombre}: ${eurosText(t.valor_a)}, ${decimal(t.valor_b)} %`;
}

/** Escalas del gráfico: posición en px de una renta (X) y de un paro (Y), y las marcas de cada eje. */
export interface Escalas {
  x: (v: number) => number;
  y: (v: number) => number;
  xs: number[];
  ys: number[];
  g: { w: number; h: number; l: number; r: number; t: number; b: number };
}

/** Escalas para un ancho de `width` px: la geometría del sistema (`frame`) con sitio para los rótulos de los ejes. */
export function escalas(d: CruceDatos, width: number): Escalas {
  const f = frame(width > 0 ? width : 640);
  const g = { ...f, l: f.l + 24, r: 24, t: 16, b: f.b + 28 };
  const rentas = d.territorios.map((q) => q.valor_a);
  const xs = ticksIn(Math.min(...rentas), Math.max(...rentas));
  const ys = yTicks(d.territorios.map((q) => q.valor_b));
  const [x0, x1, y0, y1] = [xs[0], xs[xs.length - 1], ys[0], ys[ys.length - 1]] as [number, number, number, number];
  const x = (v: number): number => g.l + ((v - x0) / (x1 - x0)) * (g.w - g.l - g.r);
  const y = (v: number): number => g.t + ((y1 - v) / (y1 - y0)) * (g.h - g.t - g.b);
  return { x, y, xs, ys, g };
}

/** Rejilla, marcas (las del eje X, separadas al menos 72 px para que no se pisen) y rótulos de los ejes (magnitud y unidad). */
export function ejesDispersion(e: Escalas): string {
  const { g, x, y } = e;
  const filas = e.ys.map((v) => `<line class="${v === 0 ? 'rel-zero' : 'rel-grid'}" x1="${g.l}" x2="${g.w - g.r}" y1="${n1(y(v))}" y2="${n1(y(v))}"/><text class="rel-axis rel-axis-y" x="${g.l - 8}" y="${n1(y(v))}">${tickText(v)}</text>`).join('');
  const cada = Math.ceil(72 / ((g.w - g.l - g.r) / (e.xs.length - 1)));
  const columnas = e.xs
    .filter((_, i) => i % cada === 0)
    .map((v) => `<text class="rel-axis rel-axis-x" x="${n1(x(v))}" y="${g.h - g.b + 18}">${eurosText(v)}</text>`)
    .join('');
  const ejeX = `<text class="rel-axis-title" data-testid="relaciones-eje-x" x="${n1((g.l + g.w - g.r) / 2)}" y="${g.h - 6}" text-anchor="middle">Renta neta media por persona (€)</text>`;
  const ejeY = `<text class="rel-axis-title" data-testid="relaciones-eje-y" x="${n1(-(g.t + (g.h - g.t - g.b) / 2))}" y="14" text-anchor="middle" transform="rotate(-90)">Tasa de paro (%)</text>`;
  return `${filas}${columnas}${ejeX}${ejeY}`;
}

/** Un círculo por territorio, en (renta, paro), con su nombre accesible y sus dos valores exactos. */
export function puntosDispersion(d: CruceDatos, e: Escalas): string {
  return d.territorios
    .map((q) => `<g data-testid="dispersion-point" data-territorio="${q.nombre}" data-renta="${q.valor_a}" data-paro="${q.valor_b}"><circle data-testid="relaciones-punto" class="punto punto-disp" cx="${n1(e.x(q.valor_a))}" cy="${n1(e.y(q.valor_b))}" r="6" data-codigo="${q.codigo}" data-renta="${q.valor_a}" data-paro="${q.valor_b}" data-territorio="${q.nombre}" data-anio="${d.periodo}" role="graphics-symbol" aria-label="${q.nombre}"><title>${puntoTitulo(q)}</title></circle></g>`)
    .join('');
}

/** SVG de dispersión: X = renta (€), Y = paro (%), un punto por territorio y los rótulos de los ejes. */
export function dispersion(d: CruceDatos, width: number): string {
  const e = escalas(d, width);
  return `<svg class="rel-svg" viewBox="0 0 ${e.g.w} ${e.g.h}" width="${e.g.w}" height="${e.g.h}" data-periodo="${d.periodo}" role="graphics-document" aria-roledescription="gráfico de dispersión" aria-label="Renta neta media por persona y tasa de paro por comunidad autónoma, ${d.periodo}">${ejesDispersion(e)}${puntosDispersion(d, e)}</svg>`;
}

/**
 * Hoja del componente de dispersión: puntos con el color de la primera serie y un borde del fondo (se distinguen aunque
 * se solapen) y rótulos de los ejes. Solo usa tokens.
 */
export const SCATTER_STYLE =
  '.punto-disp{fill:var(--color-series-ipc);fill-opacity:.8;stroke:var(--color-bg);stroke-width:var(--border-width)}' +
  '.rel-axis-title{fill:var(--color-text);font-size:var(--font-size-axis);font-weight:700}';

/** Caja del componente de dispersión, con su marca de pruebas: el script dibuja dentro el SVG de `dispersion`. */
export function scatterBox(id: string): string {
  return `<div class="rel-chart" id="${id}" data-testid="relaciones-grafico"></div>`;
}

/**
 * Figura del sistema de gráficos (la misma clase y marca que la del gráfico del IPC) con la caja de dispersión y, detrás,
 * `pie` (la nota del gráfico).
 */
export function scatterFigure(id: string, pie: string): string {
  return `<div class="rel-figure" data-testid="chart-figure">${scatterBox(id)}${pie}</div>`;
}
