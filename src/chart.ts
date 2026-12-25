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

/** Nombre del punto con sus dos valores, el paro tal como lo sirven los datos: «Aragón: 16 717 €, 8,1 %». */
export function puntoTitulo(t: Territorio): string {
  return `${t.nombre}: ${eurosText(t.valor_a)}, ${String(t.valor_b).replace('.', ',')} %`;
}

/** Identificador de un territorio para las marcas de prueba: «Balears, Illes» → «baleares», «Rioja, La» → «la-rioja». */
export function puntoSlug(nombre: string): string {
  const base = nombre.slice(0, `${nombre},`.indexOf(','));
  const slug = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return ({ balears: 'baleares', rioja: 'la-rioja' } as Record<string, string | undefined>)[slug] ?? slug;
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
  const ejeX = `<text class="rel-axis-title" data-testid="relaciones-eje-x" x="${n1((g.l + g.w - g.r) / 2)}" y="${g.h - 6}" text-anchor="middle"><tspan data-testid="scatter-axis-x-label">Renta neta media por persona (€)</tspan></text>`;
  const ejeY = `<text class="rel-axis-title" data-testid="relaciones-eje-y" x="${n1(-(g.t + (g.h - g.t - g.b) / 2))}" y="14" text-anchor="middle" transform="rotate(-90)"><tspan data-testid="scatter-axis-y-label">Tasa de paro (%)</tspan></text>`;
  return `${filas}${columnas}${ejeX}${ejeY}`;
}

/** Un punto del plano, en px del SVG. */
export interface Pt {
  x: number;
  y: number;
}

/** Recorte de Sutherland–Hodgman de `poli` por la mediatriz de a→b: queda la parte más cercana a `a` (y la propia mediatriz). */
export function recorteSemiplano(poli: Pt[], a: Pt, b: Pt): Pt[] {
  const [dx, dy, mx, my] = [b.x - a.x, b.y - a.y, (a.x + b.x) / 2, (a.y + b.y) / 2];
  const f = (p: Pt): number => (p.x - mx) * dx + (p.y - my) * dy;
  const fuera: Pt[] = [];
  poli.forEach((p, k) => {
    const q = poli[(k + 1) % poli.length] as Pt;
    const [fp, fq] = [f(p), f(q)];
    if (fp <= 0) fuera.push(p);
    if (fp * fq < 0) fuera.push({ x: p.x + (fp / (fp - fq)) * (q.x - p.x), y: p.y + (fp / (fp - fq)) * (q.y - p.y) });
  });
  return fuera;
}

/**
 * Zona de impacto del punto `i`: su celda de Voronoi entre `centros`, dentro del cuadrado de ±`radio` px. Así el centro de
 * cada punto (y toda su celda) recibe el puntero aunque un vecino casi igual se le superponga. Un centro idéntico al suyo
 * no recorta nada (su mediatriz no existe). Devuelve el atributo `points` de un `<polygon>`.
 */
export function celdaPunto(i: number, centros: Pt[], radio: number): string {
  const c = centros[i] as Pt;
  const cuadrado = [
    { x: c.x - radio, y: c.y - radio },
    { x: c.x + radio, y: c.y - radio },
    { x: c.x + radio, y: c.y + radio },
    { x: c.x - radio, y: c.y + radio },
  ];
  return centros
    .reduce((poli, o) => recorteSemiplano(poli, c, o), cuadrado)
    .map((p) => `${n1(p.x)},${n1(p.y)}`)
    .join(' ');
}

/**
 * Un territorio: el grupo seleccionable (objetivo táctil de 24 px por 24 px centrado en el punto, con el foco, el nombre
 * accesible y `aria-pressed`) con el círculo dibujado y, debajo, la zona transparente que le da el tamaño.
 */
export function puntoMarcado(q: Territorio, c: Pt, periodo: string): string {
  const [slug, x, y] = [puntoSlug(q.nombre), n1(c.x), n1(c.y)];
  const datos = `data-codigo="${q.codigo}" data-renta="${q.valor_a}" data-paro="${q.valor_b}" data-territorio="${q.nombre}"`;
  const zona = `<circle class="punto-zona" cx="${x}" cy="${y}" r="12" fill="transparent" clip-path="url(#scatter-clip-${slug})"></circle>`;
  const punto = `<circle data-testid="scatter-point-${slug}" class="punto punto-disp" tabindex="-1" cx="${x}" cy="${y}" r="6" clip-path="url(#scatter-clip-${slug})" ${datos} data-anio="${periodo}" role="graphics-symbol" aria-label="${q.nombre}"></circle>`;
  return `<g data-testid="dispersion-point" data-territorio="${q.nombre}" data-renta="${q.valor_a}" data-paro="${q.valor_b}"><g data-testid="scatter-point" tabindex="0" role="button" aria-pressed="false" aria-label="${q.nombre}" ${datos}>${zona}${punto}</g></g>`;
}

/**
 * Un círculo por territorio, en (renta, paro), con su nombre accesible y sus dos valores exactos. Cada círculo se recorta
 * a su celda (`celdaPunto`, radio 12 > el r activo de 10): ningún vecino le tapa el centro al puntero, al dedo ni al foco.
 */
export function puntosDispersion(d: CruceDatos, e: Escalas): string {
  const centros = d.territorios.map((q) => ({ x: Number(n1(e.x(q.valor_a))), y: Number(n1(e.y(q.valor_b))) }));
  const celdas = d.territorios.map((q, i) => `<clipPath id="scatter-clip-${puntoSlug(q.nombre)}"><polygon points="${celdaPunto(i, centros, 12)}"/></clipPath>`).join('');
  const puntos = d.territorios
    .map((q, i) => puntoMarcado(q, centros[i] as Pt, d.periodo))
    .join('');
  return `<defs>${celdas}</defs><g data-testid="scatter-chart" role="group" aria-label="Territorios">${puntos}</g>`;
}

/** SVG de dispersión: X = renta (€), Y = paro (%), un punto por territorio y los rótulos de los ejes. */
export function dispersion(d: CruceDatos, width: number): string {
  const e = escalas(d, width);
  return `<svg class="rel-svg" viewBox="0 0 ${e.g.w} ${e.g.h}" width="${e.g.w}" height="${e.g.h}" data-periodo="${d.periodo}" data-testid="scatter-renta-paro" role="graphics-document" aria-roledescription="gráfico de dispersión" aria-label="Renta neta media por persona y tasa de paro por comunidad autónoma, ${d.periodo}">${ejesDispersion(e)}${puntosDispersion(d, e)}</svg>`;
}

/** Lo que la interacción usa de un punto (círculo) del gráfico. */
export interface PuntoDisp {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  closest(selector: string): (PuntoDisp & { classList: ClasesDisp }) | null;
  classList: ClasesDisp;
}

/** Lo que la interacción usa de una lista de clases. */
export interface ClasesDisp {
  add(name: string): void;
  remove(name: string): void;
}

/** Lo que la interacción usa de la etiqueta de valores. */
export interface TipDisp {
  textContent: string | null;
  hidden: boolean;
  offsetWidth: number;
  offsetHeight: number;
  style: { left: string; top: string };
}

/** Un suceso del puntero o del foco. */
export interface SucesoDisp {
  target: unknown;
  pointerType?: string;
}

/** Algo que recibe oyentes de sucesos (el documento o la caja del gráfico). */
export interface EscuchaDisp {
  addEventListener(type: string, listener: (e: SucesoDisp) => void): void;
}

/** Territorio de un punto del gráfico, leído de sus atributos (nombre, renta y paro tal como los sirven los datos). */
export function territorioDe(p: PuntoDisp): Territorio {
  return {
    codigo: String(p.getAttribute('data-codigo')),
    nombre: String(p.getAttribute('data-territorio')),
    valor_a: Number(p.getAttribute('data-renta')),
    valor_b: Number(p.getAttribute('data-paro')),
  };
}

/** Posición izquierda de la etiqueta: centrada en `centro`, sin salirse de [0, caja]. */
export function posicionTip(centro: number, ancho: number, caja: number): number {
  return Math.min(Math.max(centro - ancho / 2, 0), Math.max(0, caja - ancho));
}

/**
 * Valor exacto y resalte de los puntos de la dispersión: un solo punto activo a la vez, con el ratón (al pasar), el dedo
 * (al tocar) o el teclado (al llegar el foco). Muestra su nombre y sus dos valores en `tip` (dentro de `figura`, de
 * posición relativa), sin pisar el punto, y lo quita al retirar el ratón, salir el foco o tocar fuera de un punto.
 */
export function activarPuntos(raiz: EscuchaDisp, caja: EscuchaDisp, figura: { getBoundingClientRect(): { left: number; top: number; width: number } }, tip: TipDisp): void {
  let activo: ReturnType<PuntoDisp['closest']> = null;
  const puntoDe = (t: unknown): ReturnType<PuntoDisp['closest']> => {
    const el = t as Partial<PuntoDisp> & { querySelector?(selector: string): unknown };
    const grupo = typeof el.getAttribute === 'function' && el.getAttribute('data-testid') === 'scatter-point';
    const propio = typeof el.closest === 'function' ? el.closest('.punto-disp') : null;
    return propio ?? ((grupo && typeof el.querySelector === 'function' ? el.querySelector('.punto-disp') : null) as ReturnType<PuntoDisp['closest']>);
  };
  const quitar = (): void => {
    if (activo !== null) {
      activo.classList.remove('punto-activo');
      activo.setAttribute('r', '6');
      activo.closest('svg')?.classList.remove('hay-activo');
    }
    activo = null;
    tip.hidden = true;
  };
  const mostrar = (p: NonNullable<typeof activo>): void => {
    quitar();
    activo = p;
    p.classList.add('punto-activo');
    p.setAttribute('r', '10');
    p.closest('svg')?.classList.add('hay-activo');
    tip.textContent = puntoTitulo(territorioDe(p));
    tip.hidden = false;
    const f = figura.getBoundingClientRect();
    const r = p.getBoundingClientRect();
    const arriba = r.top - f.top - tip.offsetHeight - 8;
    tip.style.left = `${posicionTip(r.left + r.width / 2 - f.left, tip.offsetWidth, f.width)}px`;
    tip.style.top = `${arriba >= 0 ? arriba : r.top - f.top + r.height + 8}px`;
  };
  const activar = (e: SucesoDisp): void => {
    const p = puntoDe(e.target);
    if (p !== null) mostrar(p);
  };
  caja.addEventListener('pointerover', activar);
  caja.addEventListener('focusin', activar);
  caja.addEventListener('focusout', quitar);
  caja.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'mouse') quitar();
  });
  raiz.addEventListener('pointerdown', (e) => {
    const p = puntoDe(e.target);
    if (p === null) quitar();
    else mostrar(p);
  });
}

/** Lo que la selección usa de un punto seleccionable. */
export interface PuntoSel extends PuntoDisp {
  focus(): void;
}

/** Un suceso de teclado o de clic sobre la caja del gráfico. */
export interface SucesoSel extends SucesoDisp {
  key?: string;
  preventDefault?(): void;
}

/** Lo que la selección usa de la caja del gráfico. */
export interface CajaSel {
  addEventListener(type: string, listener: (e: SucesoSel) => void): void;
  querySelectorAll(selector: string): ArrayLike<PuntoSel>;
}

/** Los tres textos donde se muestra el territorio seleccionado. */
export interface TextosSel {
  nombre: { textContent: string | null };
  renta: { textContent: string | null };
  paro: { textContent: string | null };
}

/**
 * Selección de un punto de la dispersión con el ratón, el dedo (clic) o el teclado (Enter o espacio; las flechas pasan
 * al punto anterior o siguiente). El punto elegido queda con `aria-pressed="true"` y su nombre, renta y paro en `textos`.
 * Devuelve cómo volver a marcar la selección tras redibujar el gráfico.
 */
export function seleccionarPuntos(caja: CajaSel, textos: TextosSel): () => void {
  let codigo: string | null = null;
  const lista = (): PuntoSel[] => Array.from(caja.querySelectorAll('[data-testid="scatter-point"]'));
  const puntoDe = (t: unknown): PuntoSel | null => {
    const el = t as Partial<PuntoSel>;
    return typeof el.closest === 'function' ? (el.closest('[data-testid="scatter-point"]') as PuntoSel | null) : null;
  };
  const marcar = (): void => {
    let elegido: PuntoSel | undefined;
    for (const p of lista()) {
      const es = p.getAttribute('data-codigo') === codigo;
      p.setAttribute('aria-pressed', String(es));
      if (es) elegido = p;
    }
    if (elegido === undefined) return;
    const t = territorioDe(elegido);
    textos.nombre.textContent = t.nombre;
    textos.renta.textContent = eurosText(t.valor_a);
    textos.paro.textContent = `${String(t.valor_b).replace('.', ',')} %`;
  };
  const elegir = (p: PuntoSel | null): void => {
    if (p === null) return;
    codigo = String(p.getAttribute('data-codigo'));
    marcar();
  };
  const mover = (p: PuntoSel, paso: number): void => {
    const puntos = lista();
    puntos[(puntos.indexOf(p) + paso + puntos.length) % puntos.length]?.focus();
  };
  caja.addEventListener('click', (e) => elegir(puntoDe(e.target)));
  caja.addEventListener('keydown', (e) => {
    const p = puntoDe(e.target);
    const paso = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number | undefined>)[String(e.key)];
    if (p === null) return;
    if (paso !== undefined) mover(p, paso);
    else if (e.key === 'Enter' || e.key === ' ') elegir(p);
    else return;
    e.preventDefault?.();
  });
  return marcar;
}

/**
 * Hoja del componente de dispersión: puntos con el color de la primera serie y un borde del fondo (se distinguen aunque
 * se solapen) y rótulos de los ejes. Solo usa tokens.
 */
export const SCATTER_STYLE =
  '.punto-disp{fill:var(--color-series-ipc);fill-opacity:.8;stroke:var(--color-bg);stroke-width:var(--border-width)}' +
  '.hay-activo .punto-disp{fill:var(--color-series-wages);fill-opacity:1}.hay-activo .punto-activo{fill:var(--color-text);stroke:var(--color-accent);stroke-width:calc(var(--border-width) * 2)}' +
  '[data-testid="scatter-point"]{cursor:pointer;outline:none}[data-testid="scatter-point"]:focus-visible .punto-disp{outline:var(--space-1) solid var(--color-accent);outline-offset:var(--space-1)}' +
  '[data-testid="scatter-point"][aria-pressed="true"] .punto-disp{fill:var(--color-text);stroke:var(--color-accent);stroke-width:calc(var(--border-width) * 2)}' +
  '.rel-disp-sel{margin:var(--space-0);font-variant-numeric:tabular-nums;color:var(--color-text)}.rel-disp-sel dt{font-weight:700}' +
  '.rel-figure{position:relative}.rel-disp-tip{position:absolute;z-index:1;pointer-events:none;width:max-content;max-width:100%;background:var(--color-text);color:var(--color-bg);font-variant-numeric:tabular-nums;font-weight:700;border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2)}.rel-disp-tip[hidden]{display:none}' +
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
  return `<div class="rel-figure" id="${id}-figura" data-testid="chart-figure">${scatterBox(id)}<div class="rel-disp-tip" id="${id}-tip" data-testid="chart-tooltip" role="status" hidden></div>${pie}</div>`;
}
