/**
 * Lógica de la página «Relaciones» que corre en el navegador: lee los datos del IPC solo de la consulta «serie»
 * (data/serie/ipc-general/espana.json, ver public/data/README.md) y dibuja con ellos la frase de conclusión, el gráfico de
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

/** «2026-10» → «octubre de 2026» (el formato de los avisos). */
export function monthDe(periodo: string): string {
  return monthLabel(periodo).replace(' ', ' de ');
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

/** Respuesta de la consulta «serie» (objeto con `datos`) o lista de registros → puntos, del mes más antiguo al más reciente. */
export function puntos(data: unknown): Punto[] {
  const list = Array.isArray(data) ? data : (data as { datos?: unknown } | null)?.datos;
  if (!Array.isArray(list)) throw new Error('El fichero de datos no es una lista');
  const out = list.filter(isPunto).map((r) => ({ periodo: r.periodo, valor: r.valor }));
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

/** Lista de datos del gráfico, un elemento por periodo: «agosto de 2026: 2,1 %». Va oculta a los lectores (cada punto ya lleva su nombre). */
export function datosHtml(p: Punto[]): string {
  return p.map((r) => `<li data-testid="ipc-dato">${monthDe(r.periodo)}: ${decimal(r.valor)} %</li>`).join('');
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

/** SVG del gráfico de líneas, una marca por punto, con su periodo y su valor; `fin` escribe la etiqueta del último valor. */
export function chart(p: Punto[], width: number, fin: (v: number) => string = signed): string {
  const f = frame(width > 0 ? width : 640);
  const ticks = yTicks(p.map((r) => r.valor));
  const min = ticks[0] as number;
  const max = ticks[ticks.length - 1] as number;
  const innerW = f.w - f.l - f.r;
  const x = (i: number): number => f.l + (p.length === 1 ? innerW / 2 : (i * innerW) / (p.length - 1));
  const y = (v: number): number => f.t + ((max - v) / (max - min)) * (f.h - f.t - f.b);
  const gridRows = ticks
    .map((t) => `<line class="${t === 0 ? 'rel-zero' : 'rel-grid'}" x1="${f.l}" x2="${f.w - f.r}" y1="${n1(y(t))}" y2="${n1(y(t))}"/><text class="rel-axis rel-axis-y" x="${f.l - 8}" y="${n1(y(t))}">${tickText(t)}</text>`)
    .join('');
  const grid = `<g data-testid="ipc-chart-axis-y"><g data-testid="chart-axis-y">${gridRows}</g></g>`;
  const labelRows = xLabels(p, innerW)
    .map((i) => `<text class="rel-axis rel-axis-x" x="${n1(x(i))}" y="${f.h - f.b + 18}">${xText((p[i] as Punto).periodo)}</text>`)
    .join('');
  const labels = `<g data-testid="ipc-chart-axis-x"><g data-testid="chart-axis-x">${labelRows}</g></g>`;
  const line = `<polyline class="rel-line" data-testid="ipc-chart-series" points="${p.map((r, i) => n1(x(i)) + ',' + n1(y(r.valor))).join(' ')}"/>`;
  const radius = p.length > 60 ? 2 : 3.5;
  const dots = p
    .map((r, i) => {
      const last = i === p.length - 1;
      const circle = `<circle data-testid="chart-point" class="punto${last ? ' punto-ultimo' : ''}" cx="${n1(x(i))}" cy="${n1(y(r.valor))}" r="${last ? 5 : radius}" data-periodo="${r.periodo}" data-month="${r.periodo}" data-valor="${r.valor}" role="graphics-symbol" aria-label="${pointLabel(r)}"><title>${pointLabel(r)}</title></circle>`;
      return `<g data-testid="grafico-ipc-dato">${circle}${datoTexto(r, x(i), y(r.valor), i < p.length / 2)}</g>`;
    })
    .join('');
  const last = p[p.length - 1] as Punto;
  const lx = n1(x(p.length - 1) + 10);
  const ly = y(last.valor);
  const end = `<g data-testid="ipc-chart-legend"><g data-testid="chart-legend"><text class="rel-end" data-testid="ipc-chart-label" x="${lx}" y="${n1(ly)}">${fin(last.valor)}</text><text class="rel-end-name" x="${lx}" y="${n1(ly + 16)}">IPC general</text></g></g>`;
  return `<svg class="rel-svg" viewBox="0 0 ${f.w} ${f.h}" width="${f.w}" height="${f.h}" role="graphics-document" aria-roledescription="gráfico de líneas" aria-label="Variación anual del IPC general de España, mes a mes" aria-describedby="rel-frase" tabindex="0" data-testid="grafico-ipc">${grid}${labels}${innerW >= 400 ? peak(p, x, y) : ''}${line}${dots}${end}</svg>`;
}

/**
 * Texto de un dato del gráfico, junto a su punto: el periodo («enero 2026») y el valor («2,8»), como en la tabla. Es
 * transparente y no recibe el puntero (el punto ya lleva su nombre accesible, así que tampoco se lee dos veces); en la
 * primera mitad sale hacia la derecha del punto y en la segunda hacia la izquierda, para no salirse del gráfico.
 */
export function datoTexto(r: Punto, cx: number, cy: number, haciaDerecha: boolean): string {
  return `<text class="rel-dato" x="${n1(cx)}" y="${n1(cy)}" text-anchor="${haciaDerecha ? 'start' : 'end'}" opacity="0" pointer-events="none" aria-hidden="true"><tspan data-testid="grafico-ipc-dato-periodo">${monthLabel(r.periodo)}</tspan> <tspan data-testid="grafico-ipc-dato-valor">${decimal(r.valor)}</tspan></text>`;
}

/** Nota sobre el máximo de la serie, si no es el último punto (ese ya lleva su etiqueta). */
export function peak(p: Punto[], x: (i: number) => number, y: (v: number) => number): string {
  const top = p.reduce((best, r, i) => (r.valor > (p[best] as Punto).valor ? i : best), 0);
  if (top === p.length - 1) return '';
  const r = p[top] as Punto;
  const anchor = top < p.length / 2 ? 'start' : 'end';
  return `<text class="rel-peak" text-anchor="${anchor}" x="${n1(x(top))}" y="${n1(y(r.valor) - 12)}">Máximo: ${signed(r.valor)} (${monthLabel(r.periodo)})</text>`;
}

/** Texto de la etiqueta de un mes: «marzo 2024: 3,2 %» (el mismo valor que la tabla). */
export function tipText(r: Punto): string {
  return `${monthLabel(r.periodo)}: ${decimal(r.valor)} %`;
}

/** Posición izquierda de la etiqueta: centrada en `centro`, sin salirse de [0, caja]. */
export function tipLeft(centro: number, ancho: number, caja: number): number {
  return Math.min(Math.max(centro - ancho / 2, 0), Math.max(0, caja - ancho));
}

/** Marca del resalte: un anillo centrado en el punto, que no recibe el puntero. */
export function highlightHtml(cx: string, cy: string): string {
  return `<circle class="punto-resalte" data-testid="ipc-chart-point-active" cx="${cx}" cy="${cy}" r="8" fill="none" pointer-events="none"/>`;
}

/** Lo que la etiqueta usa de un elemento. */
export interface Caja {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Punta {
  getAttribute(name: string): string | null;
  getBoundingClientRect(): Caja;
  closest(selector: string): Punta | null;
}

export interface Etiqueta {
  textContent: string | null;
  hidden: boolean;
  offsetWidth: number;
  offsetHeight: number;
  style: { left: string; top: string };
  getBoundingClientRect(): Caja;
}

export interface Lienzo {
  querySelector(selector: string): { remove(): void; } | null;
  insertAdjacentHTML(position: 'beforeend', html: string): void;
}

export interface Suceso {
  target: unknown;
  pointerType?: string;
  key?: string;
  preventDefault?(): void;
}

export interface Zona {
  querySelector(selector: string): unknown;
  querySelectorAll(selector: string): ArrayLike<Punta>;
  addEventListener(type: string, listener: (e: Suceso) => void): void;
}

export interface Raiz {
  addEventListener(type: string, listener: (e: Suceso) => void): void;
}

/** Posición a la que lleva una flecha desde `actual` (-1: ninguna) entre `total` meses; undefined si no se mueve. */
export function destinoFlecha(tecla: string | undefined, actual: number, total: number): number | undefined {
  const paso = ({ ArrowRight: 1, ArrowLeft: -1 } as Record<string, number | undefined>)[String(tecla)];
  if (paso === undefined) return undefined;
  const inicio = paso === 1 ? 0 : total - 1;
  const destino = actual < 0 ? inicio : actual + paso;
  return destino >= 0 && destino < total ? destino : undefined;
}

/**
 * Etiqueta y resalte de un mes: con el ratón al pasar por su punto y, en pantalla táctil, al tocarlo; permanece hasta
 * tocar otro mes o fuera del gráfico. `figura` es la caja que contiene la etiqueta (posición relativa).
 */
export function interactuar(zona: Zona, figura: { getBoundingClientRect(): Caja }, tip: Etiqueta, raiz: Raiz): void {
  const punto = (t: unknown): Punta | null => {
    const el = t as Punta | null;
    return el !== null && typeof el.closest === 'function' ? el.closest('[data-periodo]') : null;
  };
  let activo: Punta | null = null;
  const quitar = (): void => {
    activo = null;
    const svg = zona.querySelector('svg') as Lienzo | null;
    svg?.querySelector('[data-testid="ipc-chart-point-active"]')?.remove();
    tip.hidden = true;
  };
  const mostrar = (p: Punta): void => {
    quitar();
    activo = p;
    const svg = zona.querySelector('svg') as Lienzo | null;
    svg?.insertAdjacentHTML('beforeend', highlightHtml(String(p.getAttribute('cx')), String(p.getAttribute('cy'))));
    tip.textContent = tipText({ periodo: String(p.getAttribute('data-periodo')), valor: Number(p.getAttribute('data-valor')) });
    tip.hidden = false;
    const caja = figura.getBoundingClientRect();
    const r = p.getBoundingClientRect();
    const left = tipLeft(r.left + r.width / 2 - caja.left, tip.offsetWidth, caja.width);
    const arriba = r.top - caja.top - tip.offsetHeight - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${arriba >= 0 ? arriba : r.top - caja.top + r.height + 8}px`;
  };
  const sobre = (e: Suceso): void => {
    const p = punto(e.target);
    if (p !== null) mostrar(p);
  };
  zona.addEventListener('keydown', (e) => {
    if (e.target !== zona.querySelector('svg')) return;
    const puntos = Array.from(zona.querySelectorAll('[data-periodo]'));
    const destino = destinoFlecha(e.key, puntos.indexOf(activo as Punta), puntos.length);
    if (destino === undefined) return;
    e.preventDefault?.();
    mostrar(puntos[destino] as Punta);
  });
  zona.addEventListener('pointerover', sobre);
  zona.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') quitar();
  });
  raiz.addEventListener('pointerdown', (e) => {
    const p = punto(e.target);
    if (p !== null) mostrar(p);
    else quitar();
  });
}

/** «2026-11-15» → «15/11/2026»; cualquier otra cosa → undefined. */
export function dmy(fecha: unknown): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fecha));
  return m === null ? undefined : `${String(m[3])}/${String(m[2])}/${String(m[1])}`;
}

/** Texto de un cambio del estado (periodo nuevo o valor revisado); undefined si viene mal formado. */
export function cambioText(c: unknown): string | undefined {
  const { tipo, periodo, antes, ahora } = (c ?? {}) as Record<string, unknown>;
  if (typeof periodo !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return undefined;
  if (tipo === 'nuevo') return `Dato nuevo: ${monthDe(periodo)}`;
  if (tipo !== 'revisado' || !Number.isFinite(antes) || !Number.isFinite(ahora)) return undefined;
  return `Dato revisado: ${monthDe(periodo)}, antes ${decimal(antes as number)} %, ahora ${decimal(ahora as number)} %`;
}

/** Estado de la descarga (cabecera JSON) como objeto; null si no hay o no es JSON. */
export function leerEstado(estado: unknown): Record<string, unknown> | null {
  if (typeof estado !== 'string') return null;
  try {
    return JSON.parse(estado) as Record<string, unknown> | null;
  } catch {
    return null;
  }
}

/** Aviso de último dato bueno: la última actualización falló y se muestran los datos anteriores. */
export function avisoFallo(s: Record<string, unknown>): string[] {
  const fecha = dmy(s.ultima_descarga);
  return s.fallo === true && fecha !== undefined ? [`Mostrando el último dato disponible del ${fecha}: no se pudo actualizar desde el INE`] : [];
}

/** Avisos de cambios: un periodo nuevo o un valor revisado. */
export function avisoCambios(s: Record<string, unknown>): string[] {
  return Array.isArray(s.cambios) ? s.cambios.flatMap((c) => cambioText(c) ?? []) : [];
}

/** Avisos que se ven junto al gráfico según el estado que acompaña a los datos (cabecera JSON); sin estado, ninguno. */
export function avisos(estado: unknown): string[] {
  const s = leerEstado(estado);
  return s === null ? [] : [...avisoFallo(s), ...avisoCambios(s)];
}

/** Los avisos como párrafos marcados para las pruebas. */
export function avisosHtml(lista: string[]): string {
  return lista.map((t) => `<p class="notice rel-aviso" data-testid="ipc-aviso">${t}</p>`).join('');
}

/** Los avisos con su marca de tipo dentro de cada párrafo: último dato bueno o cambios (el texto es el mismo de `avisos`). */
export function avisosMarcados(estado: unknown): string {
  const s = leerEstado(estado);
  if (s === null) return '';
  const marca = (id: string) => (t: string): string => `<p class="notice rel-aviso" data-testid="ipc-aviso"><span data-testid="${id}">${t}</span></p>`;
  return [...avisoFallo(s).map(marca('aviso-ultimo-dato-bueno')), ...avisoCambios(s).map(marca('aviso-cambios'))].join('');
}

/** Lista oculta con el periodo (AAAA-MM) y el valor de cada punto, en el mismo orden, marcados para las pruebas. */
export function marcasHtml(p: Punto[]): string {
  return p.map((r) => `<li><span data-testid="ipc-periodo">${r.periodo}</span> <span data-testid="ipc-valor">${r.valor}</span></li>`).join('');
}

/** Filas de la tabla de datos: una por punto, en el mismo orden, con el mismo mes y el mismo valor. */
export function tableRows(p: Punto[]): string {
  return p.map((r) => `<tr data-testid="chart-table-row" data-periodo="${r.periodo}" data-month="${r.periodo}"><td>${monthLabel(r.periodo)}</td><td>${decimal(r.valor)}</td></tr>`).join('');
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
  addEventListener?(type: string, listener: (e: Suceso) => void): void;
}

export interface Win {
  /** Estado de la última descarga, que la página guarda al leer el fichero (cabecera X-Ipc-Estado). */
  ipcEstado?: string | null;
  addEventListener(type: string, listener: () => void): void;
}

/** Los meses del tramo [desde, hasta] (ambos incluidos); sin «Desde», o si no queda ningún mes (falta «Hasta» o desde es posterior a hasta), la serie completa. */
export function tramo(p: Punto[], desde: string, hasta: string): Punto[] {
  if (desde === '') return p;
  const out = p.filter((r) => r.periodo >= desde && r.periodo <= hasta);
  return out.length === 0 ? p : out;
}

/** Opciones de un selector de mes: un mes por punto, con el elegido marcado. */
export function opcionesHtml(p: Punto[], elegido: string): string {
  return p.map((r) => `<option value="${r.periodo}"${r.periodo === elegido ? ' selected' : ''}>${monthLabel(r.periodo)}</option>`).join('');
}

/** Lo que la página usa de un selector. */
export interface Mando {
  value: string;
  innerHTML: string;
  addEventListener(type: string, listener: () => void): void;
}

/** Conecta los selectores «Desde» y «Hasta» y el botón «Ver todo» (si la página los trae): cada cambio pinta el tramo elegido. */
export function conectarTramo(el: (id: string) => unknown, p: Punto[], pintar: (v: Punto[]) => void): void {
  const [desde, hasta, todo] = ['rel-desde', 'rel-hasta', 'rel-todo'].map(el) as [Mando | null, Mando | null, Mando | null];
  if (desde === null || hasta === null || todo === null) return;
  const [first, last] = [(p[0] as Punto).periodo, (p[p.length - 1] as Punto).periodo];
  desde.innerHTML = opcionesHtml(p, first);
  hasta.innerHTML = opcionesHtml(p, last);
  desde.value = first;
  hasta.value = last;
  const aplicar = (): void => pintar(tramo(p, desde.value, hasta.value));
  desde.addEventListener('change', aplicar);
  hasta.addEventListener('change', aplicar);
  todo.addEventListener('click', () => {
    desde.value = first;
    hasta.value = last;
    pintar(p);
  });
}

/** Conecta la etiqueta del mes señalado si la página trae la figura, la etiqueta y oyentes en el documento. */
function conectarEtiqueta(doc: Doc, el: (id: string) => Nodo, grafico: Nodo): void {
  const [figura, tip] = [el('rel-figura'), el('rel-tip')] as unknown as [{ getBoundingClientRect(): Caja } | null, Etiqueta | null];
  if (figura !== null && tip !== null && doc.addEventListener !== undefined) interactuar(grafico as unknown as Zona, figura, tip, doc as Raiz);
}

/**
 * Arranca el gráfico: botón de la tabla, lectura de `url` (por defecto la consulta «serie», relativa a la página: el
 * gráfico del IPC no lee ninguna otra fuente) y dibujo
 * (también al cambiar el ancho). `fin` escribe la etiqueta del último valor. Sin botón (tabla siempre a la vista),
 * no hay nada que conmutar.
 */
export async function mount(doc: Doc, load: (url: string) => Promise<unknown>, win: Win, url = 'data/serie/ipc-general/espana.json', fin: (v: number) => string = signed): Promise<void> {
  const el = (id: string): Nodo => doc.getElementById(id) as Nodo;
  const [frase, grafico, filas, boton, tabla, aviso, datos, marcas] = ['rel-frase', 'rel-grafico', 'rel-filas', 'rel-boton', 'rel-tabla', 'rel-avisos', 'rel-datos', 'rel-marcas'].map(el) as [Nodo, Nodo, Nodo, Nodo | null, Nodo, Nodo | null, Nodo | null, Nodo | null];
  boton?.addEventListener('click', () => toggle(boton, tabla));
  conectarEtiqueta(doc, el, grafico);
  try {
    const p = puntos(await load(url));
    if (aviso !== null) aviso.innerHTML = avisosMarcados(win.ipcEstado);
    grafico.setAttribute('data-testid', 'ipc-grafico');
    frase.textContent = conclusion(p);
    let visibles = p;
    const draw = (): void => {
      grafico.innerHTML = chart(visibles, grafico.clientWidth, fin);
    };
    const pintar = (v: Punto[]): void => {
      visibles = v;
      filas.innerHTML = tableRows(v);
      if (datos !== null) datos.innerHTML = datosHtml(v);
      if (marcas !== null) marcas.innerHTML = marcasHtml(v);
      draw();
    };
    pintar(p);
    conectarTramo(el, p, pintar);
    win.addEventListener('resize', draw);
  } catch {
    frase.textContent = 'No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.';
    grafico.innerHTML = '';
  }
}

/** Lo que la portada usa de un elemento para añadirle marcado. */
export interface Insertable {
  insertAdjacentHTML(position: 'beforeend', html: string): void;
}

/** Lo que la portada usa del documento: además de buscar por id, la cabecera y el <main>. */
export interface DocPortada extends Doc {
  head: Insertable;
  querySelector(selector: 'main'): Insertable | null;
}

/**
 * Etiqueta del último valor en el gráfico del IPC de la portada: «+3,1 % anual». En la portada el único texto que
 * es solo una cifra con signo y «%» es el dato clave; la etiqueta lleva la palabra que dice qué mide.
 */
export function finAnual(v: number): string {
  return `${signed(v)} anual`;
}

/** Lo que la portada añade: la hoja (va a la cabecera) y la sección (va al final de <main>). */
export interface PiezasPortada {
  readonly estilo: string;
  readonly html: string;
}

/**
 * Gráfico del IPC de la portada: pide los datos de `url` (la consulta «serie», relativa a la portada) y, cuando llega
 * la respuesta (buena o mala), añade la hoja a la cabecera y la sección al final de <main> y dibuja con ella. Así la
 * sección nunca está a medias: si existe, ya muestra los datos de esta respuesta y sus avisos (o el error). Sin <main>
 * no hace nada.
 */
export async function montarPortada(doc: DocPortada, piezas: PiezasPortada, url: string, load: (url: string) => Promise<unknown>, win: Win): Promise<void> {
  const main = doc.querySelector('main');
  if (main === null) return;
  const pedido = load(url);
  await pedido.catch(() => undefined);
  doc.head.insertAdjacentHTML('beforeend', piezas.estilo);
  main.insertAdjacentHTML('beforeend', piezas.html);
  await mount(doc, () => pedido, win, url, finAnual);
}

/*
 * Gráfico de dispersión (FACT-62): renta neta media por persona frente a tasa de paro, un punto por territorio, con la
 * misma geometría (`frame`), marcas (`ticksIn`, `yTicks`), cifras (`n1`, `decimal`, `tickText`, `eurosText`) y avisos
 * (`leerEstado`, `dmy`) que el gráfico de líneas. Lee solo la respuesta de «cruce» (src/dispersion-view.ts la publica).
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
    .map((q) => `<circle data-testid="relaciones-punto" class="punto punto-disp" cx="${n1(e.x(q.valor_a))}" cy="${n1(e.y(q.valor_b))}" r="6" data-codigo="${q.codigo}" data-renta="${q.valor_a}" data-paro="${q.valor_b}" role="graphics-symbol" aria-label="${q.nombre}"><title>${puntoTitulo(q)}</title></circle>`)
    .join('');
}

/** SVG de dispersión: X = renta (€), Y = paro (%), un punto por territorio y los rótulos de los ejes. */
export function dispersion(d: CruceDatos, width: number): string {
  const e = escalas(d, width);
  return `<svg class="rel-svg" viewBox="0 0 ${e.g.w} ${e.g.h}" width="${e.g.w}" height="${e.g.h}" data-periodo="${d.periodo}" role="graphics-document" aria-roledescription="gráfico de dispersión" aria-label="Renta neta media por persona y tasa de paro por comunidad autónoma, ${d.periodo}">${ejesDispersion(e)}${puntosDispersion(d, e)}</svg>`;
}

/** Texto bajo el gráfico: cuántos territorios y de qué año; si la última descarga falló, desde cuándo son los datos. */
export function notaDispersion(d: CruceDatos, estado: unknown): string {
  const s = leerEstado(estado);
  const fecha = s !== null && s.fallo === true ? dmy(s.ultima_descarga) : undefined;
  const base = `${d.territorios.length} territorios, año ${d.periodo}`;
  return fecha === undefined ? base : `${base}. Se muestran los últimos datos guardados: datos del ${fecha}.`;
}

/** Lo que la página usa de un elemento. */
export interface NodoDisp {
  innerHTML: string;
  textContent: string | null;
  clientWidth: number;
}

/** Lo que la página usa del documento. */
export interface DocDisp {
  getElementById(id: string): NodoDisp | null;
}

/** Lo que la página usa de la ventana: el estado de la descarga (cabecera X-Cruce-Estado) y el cambio de ancho. */
export interface WinDisp {
  cruceEstado?: string | null;
  addEventListener(t: string, f: () => void): void;
}

/** Dibuja el gráfico con la respuesta de «cruce» de `url` (si la página trae su caja); si falla, lo dice en la nota. */
export async function montarDispersion(doc: DocDisp, load: (url: string) => Promise<unknown>, win: WinDisp, url: string): Promise<void> {
  const [caja, nota] = [doc.getElementById('rel-dispersion'), doc.getElementById('rel-dispersion-aviso')];
  if (caja === null) return;
  try {
    const d = cruceDatos(await load(url));
    const draw = (): void => {
      caja.innerHTML = dispersion(d, caja.clientWidth);
    };
    draw();
    win.addEventListener('resize', draw);
    if (nota !== null) nota.textContent = notaDispersion(d, win.cruceEstado);
  } catch {
    caja.innerHTML = '';
    if (nota !== null) nota.textContent = 'No se han podido cargar los datos de renta y paro. Vuelve a intentarlo más tarde.';
  }
}

/** Funciones que forman el script de la página, en orden. */
export const CLIENT_FUNCTIONS = [n1, monthLabel, monthDe, decimal, signed, isPunto, puntos, conclusion, pointLabel, datosHtml, dmy, cambioText, leerEstado, avisoFallo, avisoCambios, avisos, avisosHtml, avisosMarcados, marcasHtml, tipText, tipLeft, highlightHtml, destinoFlecha, interactuar, conectarEtiqueta, tramo, opcionesHtml, conectarTramo, niceStep, ticksIn, yTicks, xLabels, xText, frame, tickText, datoTexto, chart, peak, tableRows, toggle, mount];

/**
 * Lee un fichero del mismo sitio (ruta relativa a la página) y guarda el estado de la descarga que lo acompaña;
 * cualquier respuesta que no sea 2xx es un error.
 */
export const LOADER = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);window.ipcEstado=r.headers.get('x-ipc-estado');return r.json()})}";

const BOOT = `mount(document,${LOADER},window);`;

/** Cada función va en su propia línea. */
const LINE = '\n';

/** Script de la página «Relaciones» (/relaciones.js). */
export const CLIENT_SCRIPT = scriptOf(CLIENT_FUNCTIONS, BOOT);

/** Script autocontenido: las funciones, cada una en su línea, y la llamada que lo arranca. */
export function scriptOf(functions: ReadonlyArray<(...args: never[]) => unknown>, boot: string): string {
  return `(function(){\n${functions.map(String).join(LINE)}\n${boot}})();\n`;
}
