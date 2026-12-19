/**
 * Lógica de la página «Relaciones» que corre en el navegador: lee el fichero propio de datos del IPC
 * (data/ipc-variacion-anual.json, ver public/data/README.md) y dibuja con él la frase de conclusión, el gráfico de
 * líneas y la tabla de datos. Nunca consulta al INE.
 *
 * Cada función es autocontenida (no usa nada del módulo salvo otras funciones de esta lista): CLIENT_SCRIPT las
 * publica tal cual, con su propio texto, como el script de la página. Así el código que se prueba aquí es el que
 * ejecuta el navegador.
 */

/** Un punto del gráfico: el periodo (AAAA-MM) y el valor de un registro del fichero propio. */
export interface Punto {
  periodo: string;
  valor: number;
}

/** «2026-10» → «octubre 2026». */
export function monthLabel(periodo: string): string {
  const names = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `${String(names[Number(periodo.slice(5, 7)) - 1])} ${periodo.slice(0, 4)}`;
}

/** Una cifra decimal con coma, sin «-0,0» (toFixed escribe el -0 como «0.0»). */
export function decimal(v: number): string {
  return (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
}

/** Valor con signo, una cifra decimal y %: «+3,1 %», «-0,4 %». */
export function signed(v: number): string {
  const text = decimal(v);
  return `${text.startsWith('-') ? '' : '+'}${text} %`;
}

/** ¿Es un registro con un periodo mensual AAAA-MM y un valor numérico? */
export function isPunto(r: unknown): r is Punto {
  if (typeof r !== 'object' || r === null) return false;
  const { periodo, valor } = r as Record<string, unknown>;
  return typeof periodo === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) && Number.isFinite(valor);
}

/** Registros del fichero propio → puntos, del mes más antiguo al más reciente. */
export function puntos(data: unknown): Punto[] {
  if (!Array.isArray(data)) throw new Error('El fichero de datos no es una lista');
  const out = data.filter(isPunto).map((r) => ({ periodo: r.periodo, valor: r.valor }));
  if (out.length === 0) throw new Error('El fichero de datos no trae registros mensuales');
  return out.sort((a, b) => a.periodo.localeCompare(b.periodo));
}

/** Frase de conclusión: el último valor y su mes. */
export function conclusion(p: Punto[]): string {
  const last = p[p.length - 1] as Punto;
  return `En ${monthLabel(last.periodo)}, la variación anual del IPC general de España fue de ${signed(last.valor)}.`;
}

/** Nombre accesible de un punto: «octubre 2026: +3,1 %». */
export function pointLabel(r: Punto): string {
  return `${monthLabel(r.periodo)}: ${signed(r.valor)}`;
}

/** Paso «redondo» (1, 2 o 5 por una potencia de 10) para unas 4 divisiones del rango. */
export function niceStep(span: number): number {
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return Math.min(...[1, 2, 5, 10].filter((s) => s * pow >= raw)) * pow;
}

/** Marcas del eje Y: siempre incluyen el 0 y cubren todos los valores. */
export function yTicks(values: number[]): number[] {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const step = niceStep(hi - lo || 1);
  const min = Math.floor(lo / step) * step;
  const count = Math.max(1, Math.ceil(hi / step) - Math.floor(lo / step));
  return Array.from({ length: count + 1 }, (_, i) => Number((min + i * step).toFixed(6)));
}

/** Índices de los puntos con etiqueta en el eje X: los eneros, espaciados al menos `gap` px; si no hay, el primero y el último. */
export function xLabels(p: Punto[], innerW: number, gap = 56): number[] {
  const januaries = p.flatMap((r, i) => (r.periodo.endsWith('-01') ? [i] : []));
  if (januaries.length < 2) return [...new Set([0, p.length - 1])];
  const perYear = (12 * innerW) / Math.max(1, p.length - 1);
  const every = Math.ceil(gap / perYear);
  return januaries.filter((_, k) => k % every === 0);
}

/** Texto de la etiqueta de un punto del eje X: el año en enero; si no, el mes abreviado y el año. */
export function xText(periodo: string): string {
  return periodo.endsWith('-01') ? periodo.slice(0, 4) : `${monthLabel(periodo).slice(0, 3)} ${periodo.slice(0, 4)}`;
}

/** Geometría del gráfico para un ancho de `w` px: 1 unidad del SVG es 1 px de pantalla. */
export function frame(w: number): { w: number; h: number; l: number; r: number; t: number; b: number } {
  return { w, h: Math.round(Math.min(360, Math.max(240, w * 0.5))), l: 48, r: 88, t: 32, b: 32 };
}

/** Etiqueta de una marca del eje Y: «-2,5 %», «10 %». */
export function tickText(t: number): string {
  return `${String(t).replace('.', ',')} %`;
}

/** Coordenada con un decimal como mucho y sin «.0» sobrante. */
export function n1(v: number): string {
  return String(Number(v.toFixed(1)));
}

/** SVG del gráfico de líneas, una marca por punto, con su periodo y su valor. */
export function chart(p: Punto[], width: number): string {
  const f = frame(width > 0 ? width : 640);
  const ticks = yTicks(p.map((r) => r.valor));
  const min = ticks[0] as number;
  const max = ticks[ticks.length - 1] as number;
  const innerW = f.w - f.l - f.r;
  const x = (i: number): number => f.l + (p.length === 1 ? innerW / 2 : (i * innerW) / (p.length - 1));
  const y = (v: number): number => f.t + ((max - v) / (max - min)) * (f.h - f.t - f.b);
  const grid = ticks
    .map((t) => `<line class="${t === 0 ? 'rel-zero' : 'rel-grid'}" x1="${f.l}" x2="${f.w - f.r}" y1="${n1(y(t))}" y2="${n1(y(t))}"/><text class="rel-axis rel-axis-y" x="${f.l - 8}" y="${n1(y(t))}">${tickText(t)}</text>`)
    .join('');
  const labels = xLabels(p, innerW)
    .map((i) => `<text class="rel-axis rel-axis-x" x="${n1(x(i))}" y="${f.h - f.b + 18}">${xText((p[i] as Punto).periodo)}</text>`)
    .join('');
  const line = `<polyline class="rel-line" points="${p.map((r, i) => n1(x(i)) + ',' + n1(y(r.valor))).join(' ')}"/>`;
  const radius = p.length > 60 ? 2 : 3.5;
  const dots = p
    .map((r, i) => {
      const last = i === p.length - 1;
      return `<circle class="punto${last ? ' punto-ultimo' : ''}" cx="${n1(x(i))}" cy="${n1(y(r.valor))}" r="${last ? 5 : radius}" data-periodo="${r.periodo}" data-valor="${r.valor}" role="graphics-symbol" aria-label="${pointLabel(r)}"><title>${pointLabel(r)}</title></circle>`;
    })
    .join('');
  const last = p[p.length - 1] as Punto;
  const lx = n1(x(p.length - 1) + 10);
  const ly = y(last.valor);
  const end = `<text class="rel-end" x="${lx}" y="${n1(ly)}">${signed(last.valor)}</text><text class="rel-end-name" x="${lx}" y="${n1(ly + 16)}">IPC general</text>`;
  return `<svg class="rel-svg" viewBox="0 0 ${f.w} ${f.h}" width="${f.w}" height="${f.h}" role="graphics-document" aria-roledescription="gráfico de líneas" aria-label="Variación anual del IPC general de España, mes a mes" aria-describedby="rel-frase" data-testid="grafico-ipc">${grid}${labels}${innerW >= 400 ? peak(p, x, y) : ''}${line}${dots}${end}</svg>`;
}

/** Nota sobre el máximo de la serie, si no es el último punto (ese ya lleva su etiqueta). */
export function peak(p: Punto[], x: (i: number) => number, y: (v: number) => number): string {
  const top = p.reduce((best, r, i) => (r.valor > (p[best] as Punto).valor ? i : best), 0);
  if (top === p.length - 1) return '';
  const r = p[top] as Punto;
  const anchor = top < p.length / 2 ? 'start' : 'end';
  return `<text class="rel-peak" text-anchor="${anchor}" x="${n1(x(top))}" y="${n1(y(r.valor) - 12)}">Máximo: ${signed(r.valor)} (${monthLabel(r.periodo)})</text>`;
}

/** Filas de la tabla de datos: una por punto, en el mismo orden, con el mismo mes y el mismo valor. */
export function tableRows(p: Punto[]): string {
  return p.map((r) => `<tr data-periodo="${r.periodo}"><td>${monthLabel(r.periodo)}</td><td>${decimal(r.valor)}</td></tr>`).join('');
}

/** Muestra u oculta la tabla y lo anuncia en el botón. */
export function toggle(button: Nodo, table: Nodo): void {
  const open = table.hidden;
  table.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}

/** Lo que la página usa de cada elemento (lo cumple cualquier HTMLElement). */
export interface Nodo {
  innerHTML: string;
  textContent: string | null;
  hidden: boolean;
  clientWidth: number;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: () => void): void;
}

export interface Doc {
  getElementById(id: string): Nodo | null;
}

export interface Win {
  addEventListener(type: string, listener: () => void): void;
}

/** Arranca la página: botón de la tabla, lectura del fichero propio y dibujo (también al cambiar el ancho). */
export async function mount(doc: Doc, load: (url: string) => Promise<unknown>, win: Win): Promise<void> {
  const el = (id: string): Nodo => doc.getElementById(id) as Nodo;
  const [frase, grafico, filas, boton, tabla] = ['rel-frase', 'rel-grafico', 'rel-filas', 'rel-boton', 'rel-tabla'].map(el) as [Nodo, Nodo, Nodo, Nodo, Nodo];
  boton.addEventListener('click', () => toggle(boton, tabla));
  try {
    const p = puntos(await load('data/ipc-variacion-anual.json'));
    frase.textContent = conclusion(p);
    filas.innerHTML = tableRows(p);
    const draw = (): void => {
      grafico.innerHTML = chart(p, grafico.clientWidth);
    };
    draw();
    win.addEventListener('resize', draw);
  } catch {
    frase.textContent = 'No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.';
    grafico.innerHTML = '';
  }
}

/** Funciones que forman el script de la página, en orden. */
export const CLIENT_FUNCTIONS = [n1, monthLabel, decimal, signed, isPunto, puntos, conclusion, pointLabel, niceStep, yTicks, xLabels, xText, frame, tickText, chart, peak, tableRows, toggle, mount];

/** Lee el fichero propio del mismo sitio (ruta relativa a la página); cualquier respuesta que no sea 2xx es un error. */
const BOOT = "mount(document,function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})},window);";

/** Cada función va en su propia línea. */
const LINE = '\n';

/** Script de la página «Relaciones» (/relaciones.js). */
export const CLIENT_SCRIPT = `(function(){\n${CLIENT_FUNCTIONS.map(String).join(LINE)}\n${BOOT}})();\n`;
