import type { ChartData } from './chart.js';
import { escapeHtml } from './render.js';

const W = 640;
const H = 320;
const PAD = { l: 50, r: 20, t: 20, b: 60 };
/** Aire a la izquierda del eje Y y columna de etiquetas a la derecha: caben con la letra más grande de --font-size-chart (móvil). */
const LEFT = 20;
const GUTTER = 140;
/** Separación mínima entre las dos etiquetas de serie: algo más que una línea de texto con esa letra. */
const LABEL_GAP = 42;
/** Distancia horizontal del último punto a su etiqueta: deja sitio al marcador ampliado de móvil. */
const LABEL_DX = 10;
const COLORS = ['var(--color-series-ipc)', 'var(--color-series-wages)'];
const HIDDEN = '<g aria-hidden="true">';

/**
 * Hoja propia del gráfico. La animación de entrada descubre las líneas de izquierda a derecha con un recorte; dura
 * 0,2 s para que quien abra (o capture) la portada vea enseguida las series completas, hasta el último año, y no
 * existe con prefers-reduced-motion.
 */
const STYLE = '<style>line,polyline{vector-effect:non-scaling-stroke}polyline{fill-opacity:0;stroke-width:4}.grid{stroke:var(--color-grid)}.axis-line{stroke:var(--color-axis)}.focus-info{fill:var(--color-text)}.axis-x,.axis-y{fill:var(--color-text-muted);font-variant-numeric:tabular-nums}.axis-x{text-anchor:middle;dominant-baseline:text-before-edge}.axis-y{text-anchor:end}.axis-y,.series-label{dominant-baseline:central}.point:focus{outline:3px solid var(--color-accent);outline-offset:2px;stroke:var(--color-focus-chart);stroke-width:3}@media (max-width:640px){.m{display:none}}@media (prefers-reduced-motion: no-preference){.js-draw .series{clip-path:inset(-20px 100% -20px -20px);transition:clip-path .2s ease-out}.drawn .series{clip-path:inset(-20px)}}</style>';
const INFO = '<text class="focus-info" x="50" y="14"></text>';
const SCRIPT = `<script>(function(){var svg=document.querySelector('.chart');if(svg&&!matchMedia('(prefers-reduced-motion: reduce)').matches){svg.classList.add('js-draw');var d=()=>svg.classList.add('drawn');new IntersectionObserver((e,o)=>{if(e[0].isIntersecting){d();o.disconnect()}}).observe(svg);onload=()=>setTimeout(d,300)}var P=[...svg.querySelectorAll('.point')],I=svg.querySelector('.focus-info');P.forEach((p,i)=>{p.onfocus=()=>I.textContent=p.ariaLabel;p.onblur=()=>I.textContent='';p.onkeydown=e=>{var n={ArrowRight:i+1,ArrowDown:i+1,ArrowLeft:i-1,ArrowUp:i-1,Home:0,End:P.length-1}[e.key],q=P[n]||p;if(n!=null){e.preventDefault();P.forEach(x=>x.tabIndex=x==q?0:-1);q.focus()}}})})();</script>`;

/**
 * Trazo de 4 px: cubre por completo el píxel de cada punto del recorrido y sus vecinos inmediatos, así que la línea
 * continua se ve entera aunque la tarjeta caiga en una posición con decimales y la captura quede desplazada 1 px
 * (con 2 px quedaban huecos). Los huecos de la discontinua miden lo mismo que sus guiones, para que se distinga de
 * la continua también en gris y en pantallas estrechas.
 */
const dash = (k: number): string => (k === 0 ? '' : ' stroke-dasharray="8"');

interface Pt {
  x: number;
  y: number;
  xs: string;
  ys: string;
}

function marker(k: number, p: Pt, pre: string, post: string): string {
  if (k === 0) return `<circle ${pre}cx="${p.xs}" cy="${p.ys}" r="4" ${post}/>`;
  return `<rect ${pre}x="${coord(p.x - 4)}" y="${coord(p.y - 4)}" width="8" height="8" ${post}/>`;
}

/** Coordenada con un decimal como mucho y sin «.0» sobrante: el mismo punto con menos bytes. */
const coord = (v: number): string => String(+v.toFixed(1));

const fmt = (v: number): string => v.toFixed(1).replace('.', ',');

function scale(values: number[]): { min: number; max: number } {
  const min = Math.min(...values, 100);
  const max = Math.max(...values, 100);
  return { min: Math.floor(min - 1), max: Math.ceil(max + 1) };
}

export function yTicks(min: number, max: number): number[] {
  const step = Math.max(1, Math.ceil((max - min) / 4));
  const ticks: number[] = [];
  for (let t = min; t <= max; t += step) ticks.push(t);
  return ticks;
}

/** Separa dos alturas hasta dejar `gap` entre ellas: reparte el ajuste a ambos lados y conserva su orden. */
export function separate(a: number, b: number, gap = LABEL_GAP): [number, number] {
  const shift = Math.max(0, gap - Math.abs(a - b)) / 2;
  const dir = a <= b ? -1 : 1;
  return [a + dir * shift, b - dir * shift];
}

/** Ancho (unidades del gráfico) que necesita cada año con la letra grande de móvil, con holgura. */
const MOBILE_SLOT = 100;

/** Índices de los años visibles en pantallas estrechas: repartidos por igual, siempre con el primero y el último. */
export function majorYears(count: number, step: number): Set<number> {
  const last = count - 1;
  let n = Math.max(2, last + 1);
  while (n > 2 && Math.floor(last / (n - 1)) * step < MOBILE_SLOT) n--;
  const out = new Set<number>();
  for (let j = 0; j < n; j++) out.add(Math.round((j * last) / Math.max(1, n - 1)));
  return out;
}

type Y = (v: number) => number;

/**
 * Altura del eje X: algo por debajo de la marca más baja del eje Y. Así su línea no coincide con ninguna de
 * rejilla (se distingue cuál es el eje) y los años no rozan el valor más bajo con la letra grande de móvil.
 */
const AXIS_Y = H - PAD.b + 10;
const AXES = `<line class="axis-line axis-line-x" x1="${PAD.l}" y1="${AXIS_Y}" x2="${W - PAD.r}" y2="${AXIS_Y}"/><line class="axis-line axis-line-y" x1="${PAD.l}" y1="${PAD.t}" x2="${PAD.l}" y2="${AXIS_Y}"/>`;
const GRID_X = `x1="${PAD.l}" x2="${W - PAD.r}"`;

function renderGrid(min: number, max: number, y: Y): string {
  const rows = yTicks(min, max).map((t) => {
    const ty = +y(t).toFixed(1);
    const grid = `<line class="grid" ${GRID_X} y1="${ty}" y2="${ty}"/>`;
    const label = `<text class="axis-y" data-testid="eje-etiqueta" x="42" y="${ty}">${t}</text>`;
    return grid + label;
  });
  return rows.join('');
}

/** Altura de la etiqueta de cada serie: la de su último punto, separadas si quedan demasiado juntas. */
function labelYs(data: ChartData, y: Y): [number, number] {
  const ends = data.series.map((v) => y(Number(v.values[v.values.length - 1])));
  return separate(Number(ends[0]), Number(ends[1]));
}

export function renderTable(data: ChartData): string {
  const head = ['Año', ...data.series.map((s) => escapeHtml(s.name))];
  const cells = (i: number): string => data.series.map((s) => '<td>' + fmt(Number(s.values[i])) + '</td>').join('');
  const rows = data.years.map((yr, i) => `<tr><th scope="row">${yr}</th>${cells(i)}</tr>`).join('');
  const ths = head.map((h) => `<th scope="col">${h}</th>`).join('');
  return `<div class="table-card" id="datos" data-testid="tabla-caja" role="region" aria-label="Tabla de datos" tabindex="0"><table data-testid="tabla-datos"><caption>IPC y salarios por año, base 100 en ${data.years[0]}</caption><thead><tr>${ths}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/**
 * Cada serie va en un grupo con su color, que heredan los marcadores y la etiqueta. Dentro, `.series` lleva solo
 * la línea y los puntos: es lo que se recorta mientras el gráfico se dibuja (y hasta que entra en pantalla). La
 * etiqueta queda fuera de ese recorte, para que el nombre de la serie se lea desde el primer momento.
 */
function renderSeries(data: ChartData, x: number[], xs: string[], y: Y): string {
  const lx = Number(x[x.length - 1]) + LABEL_DX;
  const lys = labelYs(data, y);
  return data.series
    .map((s, k) => {
      const color = String(COLORS[k]);
      const id = k === 0 ? 'ipc' : 'salarios';
      const name = escapeHtml(s.name);
      const pts = s.values.map((v, i): Pt => {
        const py = y(v);
        return { x: Number(x[i]), y: py, xs: String(xs[i]), ys: coord(py) };
      });
      const line = pts.map((p) => `${p.xs},${p.ys}`).join(' ');
      const dots = s.values
        .map((v, i) => {
          const year = String(data.years[i]);
          const value = v.toFixed(1);
          const pre = `data-testid="marcador-${id}" class="point" data-anio="${year}" data-valor="${value}" `;
          const post = `tabindex="${k === 0 && i === 0 ? 0 : -1}" role="img" aria-label="${name} ${year}: ${value.replace('.', ',')}"`;
          return marker(k, pts[i] as Pt, pre, post);
        })
        .join('');
      const label = `<text class="series-label" aria-hidden="true" x="${lx}" y="${coord(Number(lys[k]))}">${name}</text>`;
      const drawn = `<g class="series"><polyline data-testid="serie-${id}" stroke="${color}"${dash(k)} points="${line}"/>${dots}</g>`;
      return `<g fill="${color}">${drawn}${label}</g>`;
    })
    .join('');
}

export type Trend = 'gain' | 'loss';

/** Tendencia deducida de los datos mostrados: la serie de salarios termina por encima (ganancia) o por debajo del IPC. */
export function trendOf(data: ChartData): Trend {
  const last = (i: number): number => Number(data.series[i]?.values[data.years.length - 1]);
  return last(1) < last(0) ? 'loss' : 'gain';
}

export function chartTitle(trend: Trend): string {
  const word = trend === 'loss' ? 'perdido' : 'ganado';
  return `Los salarios han ${word} poder adquisitivo frente al IPC`;
}

/** Tramo seguido de años (por su índice) en que el IPC crece más que los salarios; `lead` suma esa ventaja anual. */
interface Run {
  from: number;
  to: number;
  lead: number;
}

/** Tramos en que la variación anual del IPC es mayor que la de los salarios (cada año frente al anterior). */
function exceedRuns(ipc: number[], wages: number[]): Run[] {
  const runs: Run[] = [];
  for (let i = 1; i < ipc.length; i++) {
    const lead = Number(ipc[i]) / Number(ipc[i - 1]) - Number(wages[i]) / Number(wages[i - 1]);
    if (lead <= 0) continue;
    const last = runs[runs.length - 1];
    if (last?.to === i - 1) {
      last.to = i;
      last.lead += lead;
    } else {
      runs.push({ from: i, to: i, lead });
    }
  }
  return runs;
}

/** `r` desplaza a `best` si es más largo o, con la misma duración, si el IPC saca al menos la misma ventaja. */
function beats(r: Run, best: Run): boolean {
  const longer = r.to - r.from - (best.to - best.from);
  return longer > 0 || (longer === 0 && r.lead >= best.lead);
}

/**
 * Tramo de años en que el IPC crece más que los salarios (variación anual), según los datos mostrados. Si hay
 * varios, el más largo; si duran lo mismo, aquel en que el IPC saca más ventaja (el hecho más relevante) y, si
 * también empatan, el más reciente. Sin las dos series no hay nada que comparar y, por tanto, no hay tramo.
 */
export function exceedSpan(data: ChartData): [number, number] | undefined {
  const [ipc, wages] = data.series;
  if (ipc === undefined || wages === undefined) return undefined;
  const runs = exceedRuns(ipc.values, wages.values);
  const run = runs.reduce<Run | undefined>((best, r) => (best === undefined || beats(r, best) ? r : best), undefined);
  return run && [Number(data.years[run.from]), Number(data.years[run.to])];
}

/** Dice lo que se compara (cuánto sube cada serie ese año), no qué línea queda más alta en el gráfico. */
export function annotationText(span: [number, number]): string {
  const [a, b] = span;
  return a === b ? `IPC sube más que salarios en ${a}` : `IPC sube más que salarios: ${a}–${b}`;
}

/** Altura de cada línea de la nota (unidades del gráfico: con la letra grande de móvil) y semianchura reservada. */
const NOTE_LH = 38;
const NOTE_HALF = 170;
const NOTE_GAP = 14;

/** Parte la nota en dos líneas por el espacio más cercano a la mitad; el espacio queda al final de la primera. */
export function splitNote(text: string): [string, string] {
  const cut = text.lastIndexOf(' ', Math.floor(text.length / 2)) + 1;
  return [text.slice(0, cut), text.slice(cut)];
}

/** Anchura (unidades del gráfico) de la nota con la letra grande de móvil y con la de escritorio (≈9,4 em a 12,8 px). */
const NOTE_W = 2 * NOTE_HALF;
const NOTE_WD = 120;
/** Holgura horizontal entre la guía y el extremo del texto: la guía siempre cae dentro del texto. */
const NOTE_IN = 8;

/** Punto de una serie en unidades del gráfico: [x, y]. */
export type XY = [number, number];
type Anchor = 'end' | 'start' | 'middle';

/** Hueco horizontal que ocupa la nota: ancla del texto, su x y el tramo [a, b] que cubre en el peor caso (móvil). */
export interface Slot {
  anchor: Anchor;
  tx: number;
  a: number;
  b: number;
}

/** Alturas de una línea en `x`, interpolando en cada tramo que lo contiene. */
export function yAt(line: XY[], x: number): number[] {
  const out: number[] = [];
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1] as XY;
    const [x1, y1] = line[i] as XY;
    if (x0 < x && x < x1) out.push(y0 + ((x - x0) / (x1 - x0)) * (y1 - y0));
  }
  return out;
}

/** Alturas de todas las series sobre [a, b]: sus vértices dentro del tramo y sus valores en los dos extremos. */
export function ysIn(lines: XY[][], a: number, b: number): number[] {
  return lines.flatMap((line) => [...line.filter(([x]) => x >= a && x <= b).map(([, y]) => y), ...yAt(line, a), ...yAt(line, b)]);
}

/**
 * Huecos a los lados del punto, por orden de preferencia: el texto acaba justo a la derecha del punto (queda a su
 * izquierda, fuera de las etiquetas del eje Y) o empieza justo a su izquierda. Solo valen si el punto queda bajo
 * el texto también con la letra de escritorio, que es más estrecho.
 */
export function sideSlots(px: number): Slot[] {
  const out: Slot[] = [];
  const xe = Math.max(px + NOTE_IN, PAD.l + NOTE_W);
  if (xe <= Math.min(W - PAD.r, px + NOTE_WD - NOTE_IN)) out.push({ anchor: 'end', tx: xe, a: xe - NOTE_W, b: xe });
  const xs = Math.min(px - NOTE_IN, W - PAD.r - NOTE_W);
  if (xs >= Math.max(PAD.l, px - NOTE_WD + NOTE_IN)) out.push({ anchor: 'start', tx: xs, a: xs, b: xs + NOTE_W });
  return out;
}

/** El texto centrado en el punto, sin salirse del área del gráfico. */
export function middleSlot(px: number): Slot {
  const tx = Math.min(Math.max(px, PAD.l + NOTE_HALF), W - PAD.r - NOTE_HALF);
  return { anchor: 'middle', tx, a: tx - NOTE_HALF, b: tx + NOTE_HALF };
}

/** Borde del texto pegado a la guía, encima de todas las series del hueco; undefined si no cabe en el gráfico. */
export function edgeAbove(slot: Slot, lines: XY[][], py: number): number | undefined {
  const edge = Math.min(py, ...ysIn(lines, slot.a, slot.b)) - NOTE_GAP;
  return edge - 2 * NOTE_LH >= PAD.t ? edge : undefined;
}

/** Lo mismo por debajo de todas las series, sin pisar el eje X. */
export function edgeBelow(slot: Slot, lines: XY[][], py: number): number | undefined {
  const edge = Math.max(py, ...ysIn(lines, slot.a, slot.b)) + NOTE_GAP;
  return edge + 2 * NOTE_LH <= AXIS_Y ? edge : undefined;
}

export interface Placement {
  slot: Slot;
  edge: number;
  above: boolean;
}

/**
 * Sitio de la nota que no pisa ninguna serie: a un lado del punto (encima y, si no, debajo) y, si no, centrada. Si
 * ninguno queda libre, centrada encima del punto si cabe y, si no, debajo, como antes.
 */
export function placeNote(px: number, py: number, lines: XY[][]): Placement {
  const sides = sideSlots(px);
  const mid = middleSlot(px);
  const tries: [Slot, boolean][] = [...sides.map((s): [Slot, boolean] => [s, true]), ...sides.map((s): [Slot, boolean] => [s, false]), [mid, true], [mid, false]];
  for (const [slot, above] of tries) {
    const edge = above ? edgeAbove(slot, lines, py) : edgeBelow(slot, lines, py);
    if (edge !== undefined) return { slot, edge, above };
  }
  const above = py - NOTE_GAP - 2 * NOTE_LH >= PAD.t;
  return { slot: mid, edge: above ? py - NOTE_GAP : py + NOTE_GAP, above };
}

/**
 * Nota unida al punto del IPC del último año del tramo: dos líneas de texto en un hueco libre de las series, encima
 * o debajo del punto, y una guía vertical desde el punto hasta el texto, todo dentro del área del gráfico.
 */
function renderAnnotation(span: [number, number] | undefined, x: number[], y: Y, data: ChartData): string {
  if (span === undefined) return '';
  const i = data.years.indexOf(span[1]);
  const lines = data.series.map((s) => s.values.map((v, k): XY => [Number(x[k]), y(v)]));
  const [px, py] = (lines[0] as XY[])[i] as XY;
  const { slot, edge, above } = placeNote(px, py, lines);
  const [l1, l2] = splitNote(annotationText(span));
  const guide = `<line class="ann" data-testid="anotacion-conector" x1="${coord(px)}" y1="${coord(py)}" x2="${coord(px)}" y2="${coord(edge)}"/>`;
  // Cada línea se ancla por su línea base y se desplaza en em, así sigue a la letra que se pinta a cualquier
  // ancho: encima, el borde inferior de la 2.ª línea cae en `edge`; debajo, el superior de la 1.ª.
  const at = `x="${coord(slot.tx)}" y="${coord(edge)}"`;
  const [d1, d2] = above ? ['-1.45em', '-.25em'] : ['.95em', '2.15em'];
  const text = `<text class="ann-t" text-anchor="${slot.anchor}"><tspan ${at} dy="${d1}">${l1}</tspan><tspan ${at} dy="${d2}">${l2}</tspan></text>`;
  return `<g class="note" data-testid="anotacion">${guide}${text}</g>`;
}

/** Enlace de la portada al documento de la consulta «serie». */
export const SERIE_DOC_LINK = '<p class="serie-doc"><a href="serie.html" data-testid="serie-doc-enlace">Consulta «serie»: documentación y datos</a></p>';

export function renderChart(data: ChartData, sources = '', trend: Trend = trendOf(data)): string {
  const { min, max } = scale(data.series.flatMap((s) => s.values));
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const gaps = data.years.length - 1;
  const x = data.years.map((_, i) => PAD.l + (gaps === 0 ? iw / 2 : (i * iw) / gaps));
  const xs = x.map(coord);
  const y = (v: number): number => PAD.t + ih - ((v - min) / (max - min)) * ih;
  const major = majorYears(data.years.length, iw / Math.max(1, gaps));
  const years = data.years
    .map((yr, i) => `<text x="${String(xs[i])}" y="${AXIS_Y + 12}" class="axis-x${major.has(i) ? '" data-testid="eje-x-anio' : ' m'}">${yr}</text>`)
    .join('');
  const back = `${HIDDEN}${renderGrid(min, max, y)}${AXES}${years}</g>`;
  const title = `<figcaption>${chartTitle(trend)}</figcaption>`;
  /** Tramo de la nota. */
  const span = exceedSpan(data);
  /**
   * Dos juegos de marcas de prueba conviven sobre el mismo gráfico, y un elemento solo admite un data-testid:
   *  - `chart-card` y `chart` van en la tarjeta y en el <svg>, que son los que llevan el estilo y el tamaño.
   *  - `tarjeta-grafico` va en una figura exterior sin estilo propio ni papel para lectores de pantalla: ocupa
   *    exactamente la caja de la tarjeta. `grafico` va en el grupo que reúne todo lo que se pinta en el <svg>.
   */
  const drawn = `<g data-testid="grafico">${INFO}${back}${renderSeries(data, x, xs, y)}${renderAnnotation(span, x, y, data)}</g>`;
  const svg = `<svg role="group" aria-label="IPC frente a salarios, base 100 en ${data.years[0]}" viewBox="${-LEFT} 0 ${LEFT + W + GUTTER} ${H}" class="chart" data-testid="chart">${STYLE}${drawn}</svg>`;
  const card = `<figure class="chart-card" data-testid="chart-card">${title}${svg}</figure>`;
  return `<figure role="none" data-testid="tarjeta-grafico">${card}</figure>${sources}${renderTable(data)}${SERIE_DOC_LINK}${SCRIPT}`;
}
