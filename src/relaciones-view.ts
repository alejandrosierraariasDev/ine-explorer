/**
 * Lógica de la página «Relaciones» que corre en el navegador: lee los datos del IPC solo de la consulta «serie»
 * (data/serie/ipc-general/espana.json, ver public/data/README.md) y dibuja con ellos la frase de conclusión, el gráfico de
 * líneas y la tabla de datos. Nunca consulta al INE.
 *
 * Cada función es autocontenida (no usa nada salvo otras funciones de esta lista o del sistema de gráficos, src/chart.ts,
 * con su mismo nombre): CLIENT_SCRIPT las publica tal cual, con su propio texto, como el script de la página. Así el
 * código que se prueba aquí es el que ejecuta el navegador.
 */
import { HISTORIAL_SNIPPET } from './historial.js';
import { REGISTRO_SNIPPET } from './offline.js';
import { enRelaciones, type DocRelaciones, type MarcoRelaciones } from './relaciones-portada.js';
import { activarPuntos, cruceDatos, seleccionarPuntos, decimal, dispersion, eurosText, frame, n1, niceStep, tickText, ticksIn, yTicks, type CruceDatos, type SucesoDisp } from './chart.js';

/** Piezas del sistema de gráficos (src/chart.ts) que usa esta página, publicadas también desde aquí. */
export { activarPuntos, cruceDatos, decimal, dispersion, ejesDispersion, escalas, eurosText, frame, isTerritorio, n1, niceStep, posicionTip, puntosDispersion, puntoSlug, puntoTitulo, territorioDe, tickText, ticksIn, yTicks } from './chart.js';
export type { CruceDatos, Escalas, Territorio } from './chart.js';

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

/** Una etiqueta del eje X del sistema de gráficos: su posición y su texto. */
export interface MarcaX {
  x: number;
  y: number;
  texto: string;
}

/** Eje X del sistema de gráficos: un grupo con una etiqueta centrada por marca, marcado con `id`. */
export function ejeX(marcas: MarcaX[], id = 'chart-axis-x'): string {
  const textos = marcas.map((m) => '<text class="rel-axis rel-axis-x" x="' + n1(m.x) + '" y="' + n1(m.y) + '">' + m.texto + '</text>').join('');
  return `<g data-testid="${id}">${textos}</g>`;
}

/** Una etiqueta del eje Y del sistema de gráficos, alineada a la derecha de `x` y centrada en `y`. */
export function etiquetaY(x: number, y: number, texto: string): string {
  return `<text class="rel-axis rel-axis-y" x="${n1(x)}" y="${n1(y)}">${texto}</text>`;
}

/** Eje Y del sistema de gráficos: un grupo con sus filas (etiquetas y, si las hay, líneas de rejilla), marcado con `id`. */
export function ejeY(filas: string, id = 'chart-axis-y'): string {
  return `<g data-testid="${id}">${filas}</g>`;
}

/** Leyenda del sistema de gráficos: un grupo con su contenido, marcado con `id`. */
export function leyenda(contenido: string, id = 'chart-legend'): string {
  return `<g data-testid="${id}">${contenido}</g>`;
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
    .map((t) => `<line class="${t === 0 ? 'rel-zero' : 'rel-grid'}" x1="${f.l}" x2="${f.w - f.r}" y1="${n1(y(t))}" y2="${n1(y(t))}"/>${etiquetaY(f.l - 8, y(t), tickText(t))}`)
    .join('');
  const grid = `<g data-testid="ipc-chart-axis-y">${ejeY(gridRows)}</g>`;
  const labels = `<g data-testid="ipc-chart-axis-x">${ejeX(xLabels(p, innerW).map((i) => ({ x: x(i), y: f.h - f.b + 18, texto: xText((p[i] as Punto).periodo) })))}</g>`;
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
  const etiqueta = `<text class="rel-end" data-testid="ipc-chart-label" x="${lx}" y="${n1(ly)}">${fin(last.valor)}</text><text class="rel-end-name" x="${lx}" y="${n1(ly + 16)}">IPC general</text>`;
  const end = `<g data-testid="ipc-chart-legend">${leyenda(etiqueta)}</g>`;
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
  const marca = (id: string, hijo: (t: string) => string) => (t: string): string => `<div data-testid="${hijo(t)}"><p class="notice rel-aviso" data-testid="ipc-aviso"><span data-testid="${id}"><span data-testid="aviso-datos">${t}</span></span></p></div>`;
  return [...avisoFallo(s).map(marca('aviso-ultimo-dato-bueno', () => 'notice-last-good')), ...avisoCambios(s).map(marca('aviso-cambios', (t) => (t.startsWith('Dato nuevo') ? 'notice-new-data' : 'notice-revised-data')))].join('');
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

/** Texto bajo el gráfico: cuántos territorios y de qué año; si la última descarga falló, desde cuándo son los datos. */
export function notaDispersion(d: CruceDatos, estado: unknown): string {
  const s = leerEstado(estado);
  const fecha = s !== null && s.fallo === true ? dmy(s.ultima_descarga) : undefined;
  const base = `${d.territorios.length} territorios, año ${d.periodo}`;
  return fecha === undefined ? base : `${base}. Se muestran los últimos datos guardados: datos del ${fecha}.`;
}

/**
 * Coeficiente de correlación de Pearson de los pares (renta, paro); 0 si una variable no varía (también con menos de dos
 * pares, que no varían). Las desviaciones a la media se calculan una vez y sirven a la covarianza y a las varianzas.
 */
export function pearson(ts: Array<{ valor_a: number; valor_b: number }>): number {
  const n = ts.length;
  const ma = ts.reduce((s, t) => s + t.valor_a, 0) / n;
  const mb = ts.reduce((s, t) => s + t.valor_b, 0) / n;
  const da = ts.map((t) => t.valor_a - ma);
  const db = ts.map((t) => t.valor_b - mb);
  const cov = da.reduce((s, x, i) => s + x * (db[i] as number), 0);
  const va = da.reduce((s, x) => s + x * x, 0);
  const vb = db.reduce((s, x) => s + x * x, 0);
  return va === 0 || vb === 0 ? 0 : cov / Math.sqrt(va * vb);
}

/** Frase de conclusión de una sola oración: el año y el sentido de la relación según el signo de la correlación de Pearson. */
export function conclusionDispersion(d: CruceDatos): string {
  // Va en el script de la página tal cual: el sentido según el signo de la correlación, sin nada de fuera de la función.
  const sentido: string | undefined = { '-1': 'negativa: a más renta, menos paro', '1': 'positiva: a más renta, más paro' }[String(Math.sign(pearson(d.territorios)))];
  if (sentido === undefined) return `En ${d.periodo}, no se ve una relación clara entre la renta y el paro de las comunidades autónomas.`;
  return `En ${d.periodo}, la relación entre la renta y el paro de las comunidades autónomas es ${sentido}.`;
}

/** Tasa de paro con coma decimal: una cifra si basta (como en el punto) y dos si el dato las tiene. */
export function paroText(v: number): string {
  const r = Math.round(v * 100) / 100;
  return Math.round(r * 10) / 10 === r ? decimal(r) : r.toFixed(2).replace('.', ',');
}

/** Tabla de datos de la dispersión: título, tres cabeceras y una fila por territorio, con los mismos valores que su punto. */
export function tablaDispersion(d: CruceDatos): string {
  const filas = d.territorios
    .map((t) => `<tr data-testid="relaciones-fila" data-territorio="${t.nombre}" data-renta="${t.valor_a}" data-paro="${t.valor_b}"><td>${t.nombre}</td><td>${eurosText(t.valor_a)}</td><td>${paroText(t.valor_b)} %</td></tr>`)
    .join('');
  const cabeceras = '<th scope="col">Territorio</th><th scope="col">Renta: renta neta media por persona (€, ECV del INE)</th><th scope="col">Paro: tasa de paro, media anual (%, EPA del INE)</th>';
  return `<caption>Renta y paro por territorio, ${d.periodo}</caption><thead><tr>${cabeceras}</tr></thead><tbody>${filas}</tbody>`;
}

/** Lo que la página usa de un punto de la dispersión. */
export interface PuntoDisp {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  getBoundingClientRect(): unknown;
  style: { transform: string };
}

/** Lo que la página usa de un elemento. */
export interface NodoDisp {
  innerHTML: string;
  textContent: string | null;
  clientWidth: number;
  hidden?: boolean;
  value?: string;
  querySelectorAll?(selector: string): ArrayLike<PuntoDisp>;
  addEventListener?(type: string, listener: () => void): void;
}

/** Lo que la página usa del documento. */
export interface DocDisp {
  getElementById(id: string): NodoDisp | null;
  addEventListener?(type: string, listener: (e: SucesoDisp) => void): void;
}

/** Lo que la página usa de la ventana: el estado de la descarga (cabecera X-Cruce-Estado), el cambio de ancho y la espera. */
export interface WinDisp {
  cruceEstado?: string | null;
  addEventListener(t: string, f: () => void): void;
  setTimeout(f: () => void, ms: number): unknown;
}

/** Dónde pedir los años del selector y, con el año detrás, los datos de cada año («cruce»). */
export interface RutasDisp {
  periodos: string;
  cruce: string;
}

/** Los puntos de la dispersión dibujados en `caja`. */
export function puntosDe(caja: NodoDisp): PuntoDisp[] {
  return caja.querySelectorAll === undefined ? [] : Array.from(caja.querySelectorAll('circle[data-territorio]'));
}

/** Posición (cx, cy) de cada territorio en lo que hay dibujado ahora. */
export function posiciones(caja: NodoDisp): Map<string, string[]> {
  return new Map(puntosDe(caja).map((c) => [String(c.getAttribute('data-territorio')), [String(c.getAttribute('cx')), String(c.getAttribute('cy'))]]));
}

/** Desplazamiento (CSS, en unidades del SVG) que lleva un punto dibujado en `c` de vuelta a su posición anterior `a`. */
export function desplazamiento(c: PuntoDisp, a: string[]): string {
  return `translate(${Number(a[0]) - Number(c.getAttribute('cx'))}px,${Number(a[1]) - Number(c.getAttribute('cy'))}px)`;
}

/**
 * Anima los puntos recién dibujados, que ya están en su posición final (cx, cy): los que ya estaban salen de su posición
 * anterior con un `transform` que vuelve a cero y los nuevos aparecen (opacidad). No se animan cx ni cy, así que una
 * captura o un navegador que no anime ve siempre cada punto en su sitio. La duración (0,3 s, o ninguna con
 * prefers-reduced-motion) la fija la hoja de estilos.
 */
export function animarPuntos(caja: NodoDisp, antes: Map<string, string[]>): void {
  const puntos = puntosDe(caja);
  for (const c of puntos) {
    const a = antes.get(String(c.getAttribute('data-territorio')));
    if (a === undefined) c.setAttribute('opacity', '0');
    else c.style.transform = desplazamiento(c, a);
  }
  puntos.forEach((c) => c.getBoundingClientRect());
  for (const c of puntos) {
    c.style.transform = '';
    c.setAttribute('opacity', '1');
  }
}

/** Opciones del selector de año: una por año, con el año como texto y valor y el elegido marcado. */
export function opcionesAnio(periodos: string[], elegido: string): string {
  return periodos.map((p) => `<option value="${p}"${p === elegido ? ' selected' : ''}>${p}</option>`).join('');
}

/** Años de la respuesta del fichero de años: solo cadenas de 4 cifras, sin repetir y de menor a mayor. */
export function aniosDe(data: unknown): string[] {
  const lista = (data as { periodos?: unknown } | null)?.periodos;
  if (!Array.isArray(lista)) throw new Error('La respuesta de años no es válida');
  return Array.from(new Set(lista.filter((p): p is string => typeof p === 'string' && /^\d{4}$/.test(p)))).sort((x, y) => x.localeCompare(y));
}

/**
 * Pide `url` con `load` hasta `intentos` veces, con `pausaMs` entre dos intentos: si la app aún está descargando del INE
 * (p. ej. responde 503 justo tras arrancar), la página espera y lo vuelve a pedir en vez de quedarse sin gráfico.
 */
export async function cargarConReintentos(load: (url: string) => Promise<unknown>, url: string, win: WinDisp, intentos: number, pausaMs: number): Promise<unknown> {
  for (let i = 1; i < intentos; i++) {
    try {
      return await load(url);
    } catch {
      // Otro intento tras la pausa.
    }
    await new Promise<void>((resolve) => {
      win.setTimeout(resolve, pausaMs);
    });
  }
  return load(url);
}

/**
 * Dibuja `d` en `caja` (y la nota, si hay, con `estado`: el de la descarga de esa misma respuesta) y anima los puntos
 * desde donde estaban.
 */
export function pintarDispersion(caja: NodoDisp, nota: NodoDisp | null, d: CruceDatos, estado: Pick<WinDisp, 'cruceEstado'>): void {
  const antes = posiciones(caja);
  caja.innerHTML = dispersion(d, caja.clientWidth);
  animarPuntos(caja, antes);
  if (nota !== null) nota.textContent = notaDispersion(d, estado.cruceEstado);
}

/**
 * Selector de año: con los años que tienen renta y paro (`aniosDe` de `datos`) y `actual` elegido, cada cambio pide el
 * año con `pedir` (la consulta «cruce») y lo pinta; la respuesta de un año que ya no está elegido no se pinta.
 */
export function conectarAnio(nodos: { control: NodoDisp; selector: NodoDisp }, datos: unknown, actual: string, pedir: (anio: string) => Promise<unknown>, pintar: (d: CruceDatos) => void): void {
  const { control, selector } = nodos;
  const anios = aniosDe(datos);
  if (!anios.includes(actual)) anios.push(actual);
  anios.sort((x, y) => x.localeCompare(y));
  selector.innerHTML = opcionesAnio(anios, actual);
  selector.value = actual;
  control.hidden = false;
  selector.addEventListener?.('change', () => {
    const anio = String(selector.value);
    pedir(anio).then(
      (r) => {
        if (String(selector.value) === anio) pintar(cruceDatos(r));
      },
      () => undefined,
    );
  });
}

/**
 * Prepara el selector de año: si la página trae su etiqueta y su selector y hay `rutas`, pide el fichero de años y
 * devuelve cómo conectarlo; si falta algo o el fichero de años falla, `null` (sin propagar el fallo). Un fichero de años
 * no válido hace que `conectarAnio` lance antes de mostrar el selector.
 */
export async function prepararAnio(doc: DocDisp, load: (url: string) => Promise<unknown>, win: WinDisp, rutas?: RutasDisp): Promise<((actual: string, pintar: (d: CruceDatos) => void) => void) | null> {
  const [control, selector] = [doc.getElementById('rel-dispersion-control'), doc.getElementById('rel-dispersion-anio')];
  if (rutas === undefined || control === null || selector === null) return null;
  let datos: unknown;
  try {
    datos = await cargarConReintentos(load, rutas.periodos, win, 3, 5000);
  } catch {
    return null;
  }
  return (actual, pintar) => conectarAnio({ control, selector }, datos, actual, (a) => load(`${rutas.cruce}${encodeURIComponent(a)}.json`), pintar);
}

/**
 * Conecta la selección de puntos de la dispersión si la página trae la ficha (nombre, renta y paro) y la caja permite
 * buscar sus puntos; devuelve cómo volver a marcar la selección tras redibujar (o una función vacía si no hay ficha).
 */
export function remarcadorDe(doc: DocDisp, caja: NodoDisp): () => void {
  const [nombre, renta, paro] = [doc.getElementById('rel-sel-nombre'), doc.getElementById('rel-sel-renta'), doc.getElementById('rel-sel-paro')];
  if (nombre === null || renta === null || paro === null || caja.querySelectorAll === undefined) return (): void => undefined;
  return seleccionarPuntos(caja as unknown as Parameters<typeof seleccionarPuntos>[0], { nombre, renta, paro });
}

/**
 * Dibuja el gráfico con la respuesta de «cruce» de `url` (si la página trae su caja); si falla, lo dice en la nota.
 * Con selector de año y `rutas`, ofrece solo los años con renta y paro y, al elegir uno, pide sus datos a «cruce».
 * El año por defecto se dibuja en cuanto llegan sus datos, sin esperar a los años del selector, que se piden a la vez;
 * la etiqueta del selector ocupa su sitio aunque esté oculta, así que los puntos no se mueven cuando aparece.
 */
export async function montarDispersion(doc: DocDisp, load: (url: string) => Promise<unknown>, win: WinDisp, url: string, rutas?: RutasDisp): Promise<void> {
  const [caja, nota] = [doc.getElementById('rel-dispersion'), doc.getElementById('rel-dispersion-aviso')];
  if (caja === null) return;
  const anio = prepararAnio(doc, load, win, rutas);
  let d: CruceDatos;
  try {
    d = cruceDatos(await cargarConReintentos(load, url, win, 3, 5000));
  } catch {
    caja.innerHTML = '';
    if (nota !== null) nota.textContent = 'No se han podido cargar los datos de renta y paro. Vuelve a intentarlo más tarde.';
    return;
  }
  const [figura, tip] = [doc.getElementById('rel-dispersion-figura'), doc.getElementById('rel-dispersion-tip')] as unknown as [Parameters<typeof activarPuntos>[2] | null, Parameters<typeof activarPuntos>[3] | null];
  if (figura !== null && tip !== null && doc.addEventListener !== undefined) activarPuntos(doc as Parameters<typeof activarPuntos>[0], caja as unknown as Parameters<typeof activarPuntos>[1], figura, tip);
  // El estado de la descarga de los datos dibujados, tomado en cuanto llegan: la ventana lo pisa con cada fichero que
  // se pide después (p. ej. los años del selector), y la nota debe hablar de estos datos (también al redibujar).
  const estado = { cruceEstado: win.cruceEstado };
  const [frase, tabla] = [doc.getElementById('rel-conclusion'), doc.getElementById('rel-tabla-disp')];
  const detalle = (): void => {
    if (frase !== null) frase.textContent = conclusionDispersion(d);
    if (tabla !== null) tabla.innerHTML = tablaDispersion(d);
  };
  const remarcar = remarcadorDe(doc, caja);
  const draw = (): void => {
    pintarDispersion(caja, nota, d, estado);
    remarcar();
    if (tip !== null) tip.hidden = true;
  };
  draw();
  detalle();
  win.addEventListener('resize', draw);
  const conectar = await anio;
  try {
    conectar?.(d.periodo, (n) => {
      d = n;
      estado.cruceEstado = win.cruceEstado;
      draw();
      detalle();
    });
  } catch {
    // Sin años válidos no hay selector: el gráfico del año por defecto sigue.
  }
}

/**
 * Un nombre importado de otro módulo (p. ej. del sistema de gráficos, src/chart.ts) tal como lo escribe el transformador
 * de módulos de las pruebas: «(0,__vite_ssr_import_0__.frame)». El compilador de la web lo deja como «frame».
 */
const IMPORTADO = /\(0,\s*__vite_ssr_import_\d+__\.(\w+)\)/g;

/*
 * Mapa de calor del sistema de gráficos: la cuadrícula de la tasa de paro (INE, EPA) por comunidad autónoma y
 * trimestre de «Relaciones». Usa las mismas piezas que el gráfico de líneas: el SVG al ancho de su caja (`frame`),
 * sus ejes (`ejeX`, `ejeY`, `etiquetaY`), su leyenda (`leyenda`), sus coordenadas (`n1`), sus clases (`rel-axis`) y los
 * avisos de la descarga (`leerEstado`, `avisoFallo`). Lee solo la consulta «comparar territorios» (comparar/paro-ccaa.json).
 */

export interface HeatRow {
  nombre: string;
  /** Tasa de cada trimestre; null, undefined o cualquier otro valor que no sea un número finito es «sin dato». */
  valores: Array<number | null | undefined>;
}

export interface HeatGrid {
  periodos: string[];
  filas: HeatRow[];
  min: number;
  max: number;
}

/** Geometría de la cuadrícula para un ancho: columna de nombres (`l`), celda (`cw` × `ch`) y alto total (`h`). */
export interface HeatLayout {
  w: number;
  l: number;
  t: number;
  cw: number;
  ch: number;
  gridH: number;
  /**
   * Cómo van las etiquetas del eje X: 0 en horizontal (columnas de 52 px o más), 1 giradas −90° (de 18 px o más) y 2
   * giradas y alternadas en dos alturas (más estrechas: la caja de una etiqueta girada pasa del ancho de su columna).
   */
  modo: number;
  /** Alto del eje X: 22, 62 o 118 según el modo. */
  ax: number;
  h: number;
}

/** Lo que se usa de un elemento de la página. */
export interface HeatNodo {
  innerHTML: string;
  clientWidth?: number;
  hidden?: boolean;
  addEventListener?(type: string, listener: (ev?: HeatEvento) => void): void;
  querySelectorAll?(selector: string): ArrayLike<{ checked?: boolean; value: string }>;
}

/** Lo que se usa de un evento de los controles: el elemento que lo recibió. */
export interface HeatEvento {
  target?: unknown;
  key?: string;
  preventDefault?(): void;
}

/** Un elemento de la página con los controles del filtro: se escuchan sus cambios y se leen sus casillas y listas. */
export interface HeatFiltros extends HeatNodo {
  addEventListener: (type: string, listener: (ev?: HeatEvento) => void) => void;
  querySelectorAll: (selector: string) => ArrayLike<{ checked?: boolean; value: string }>;
}

/** Lo elegido en el filtro: posiciones de los territorios marcados y de los trimestres de inicio y fin. */
export interface HeatSel {
  idx: number[];
  desde: number;
  hasta: number;
  /**
   * Solo en la página propia de la cuadrícula, que tiene la lista de un territorio: el elegido en ella (nombre corto), o
   * cadena vacía con «Todos» (se ven los marcados en las casillas). Sin la lista, no está.
   */
  territorio?: string;
}

export interface HeatDoc {
  getElementById(id: string): HeatNodo | null;
}

export interface HeatWin {
  addEventListener(type: string, listener: () => void): void;
  location?: { pathname: string; search: string; hash: string };
  history?: { pushState(state: unknown, title: string, url: string): void };
}

/** ¿Es una tasa con dato (un número finito)? null, undefined, NaN o texto son «sin dato». */
export function heatNum(v: unknown): v is number {
  return Number.isFinite(v);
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
  return [...all].sort((a, b) => a.localeCompare(b)).slice(-n);
}

/** Respuesta de «comparar territorios» → filas por territorio y trimestres mostrados, con el mínimo y el máximo mostrados. */
export function heatGrid(data: unknown, n = 12): HeatGrid {
  const list = (data as { territorios?: unknown } | null)?.territorios;
  if (!Array.isArray(list) || list.length === 0) throw new Error('La respuesta no trae territorios');
  const terr = list.map((t) => ({ nombre: String((t as { nombre?: unknown }).nombre), datos: Array.isArray((t as { datos?: unknown }).datos) ? ((t as { datos: Array<{ periodo: unknown; valor: unknown }> }).datos) : [] }));
  const periodos = lastQuarters(terr, n);
  const filas = terr.map((t) => ({
    nombre: t.nombre,
    valores: periodos.map((p) => t.datos.filter((d) => d.periodo === p).map((d) => d.valor).find(heatNum)),
  }));
  const shown = filas.flatMap((f) => f.valores.filter(heatNum));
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

/** Nombre corto para el eje: lo que va antes de la coma («Madrid, Comunidad de» → «Madrid»). */
export function shortName(nombre: string): string {
  return nombre.split(',')[0] as string;
}

/** Geometría para `width` px (1 unidad del SVG es 1 px): el ancho del sistema de gráficos y `n` columnas que lo reparten. */
export function heatLayout(width: number, rows: number, n: number): HeatLayout {
  const w = frame(width > 0 ? width : 640).w;
  const l = 136;
  const t = 4;
  const cw = Math.max(1, (w - l - 4) / Math.max(1, n));
  const ch = Math.min(28, Math.max(16, Math.round(cw * 0.6)));
  const gridH = rows * ch;
  const modo = Number(cw < 52) + Number(cw < 18);
  const ax = [22, 62, 118][modo] as number;
  return { w, l, t, cw, ch, gridH, modo, ax, h: t + gridH + ax + 8 };
}

/**
 * Una celda: territorio y trimestre (AAAATn) en sus atributos, y su tasa (con el mismo formato que la leyenda) como único
 * texto: así la tasa es el único número que se lee de la celda (ni el año del trimestre ni otro).
 */
export function heatCell(nombre: string, periodo: string, v: unknown, at: { x: number; y: number; L: HeatLayout }, g: HeatGrid): string {
  const dato = heatNum(v);
  const fill = dato ? ` style="fill:${heatColor(v, g.min, g.max)}"` : ' class="heat-empty"';
  const box = `x="${n1(at.x)}" y="${n1(at.y)}" width="${n1(at.L.cw - 2)}" height="${n1(at.L.ch - 2)}"`;
  const title = dato ? heatValue(v) : 'sin dato';
  return `<rect data-testid="heatmap-cell" data-territory="${heatEsc(nombre)}" data-period="${periodo}" data-value="${dato ? v : ''}" ${box}${fill}><title>${title}</title></rect>`;
}

/** Una fila: el nombre del territorio (su título) y sus celdas, una por trimestre. */
export function heatRow(f: HeatRow, i: number, g: HeatGrid, L: HeatLayout): string {
  const y = L.t + i * L.ch;
  const name = heatEsc(f.nombre);
  const cells = f.valores.map((v, j) => heatCell(f.nombre, g.periodos[j] as string, v, { x: L.l + j * L.cw, y, L }, g)).join('');
  return `<g data-testid="heatmap-row" data-territory="${name}"><title>${name}</title>${cells}</g>`;
}

/** Marcas del eje X a la altura `y`: una por trimestre («T1 2024»), en el centro de su columna. */
export function heatXMarks(periodos: string[], y: number, L: HeatLayout): MarcaX[] {
  return periodos.map((p, j) => ({ x: L.l + j * L.cw + L.cw / 2, y, texto: p.slice(4) + ' ' + p.slice(0, 4) }));
}

/** Leyenda: el mínimo y el máximo de lo mostrado, con una rampa de 6 tonos entre ambos, en una franja de 24 px. */
export function heatLegend(g: HeatGrid, L: HeatLayout): string {
  const y = 12;
  const rampW = Math.max(48, Math.min(240, L.w - 104));
  const step = rampW / 6;
  const ramp = [0, 1, 2, 3, 4, 5].map((k) => `<rect x="${n1(52 + k * step)}" y="${n1(y - 6)}" width="${n1(step)}" height="12" style="fill:${heatColor(g.min + ((g.max - g.min) * k) / 5, g.min, g.max)}"/>`).join('');
  const min = `<text class="rel-axis heat-legend-text" data-testid="heatmap-legend-min" x="0" y="${n1(y)}">${heatValue(g.min)}</text>`;
  const max = `<text class="rel-axis heat-legend-text" data-testid="heatmap-legend-max" x="${n1(rampW + 104)}" y="${n1(y)}" text-anchor="end">${heatValue(g.max)}</text>`;
  return leyenda(`${min}<g aria-hidden="true">${ramp}</g>${max}`, 'heatmap-legend');
}

/**
 * Leyenda de la cuadrícula al ancho `width`, en su propio SVG: va bajo la caja de la cuadrícula (no dentro), para que
 * ninguna de las dos tape a la otra.
 */
export function heatLegendSvg(g: HeatGrid, width: number): string {
  const L = heatLayout(width, 0, 1);
  const desc = `Leyenda: de ${heatValue(g.min)} a ${heatValue(g.max)}`;
  return `<svg class="heat-svg heat-legend-svg" viewBox="0 0 ${n1(L.w)} 24" width="${n1(L.w)}" height="24" role="img" aria-label="${desc}">${heatLegend(g, L)}</svg>`;
}

/** SVG de la cuadrícula al ancho `width`: nombres (eje Y), celdas y trimestres (eje X); la leyenda va aparte. */
export function heatSvg(g: HeatGrid, width: number): string {
  const L = heatLayout(width, g.filas.length, g.periodos.length);
  const names = g.filas.map((f, i) => heatMark(etiquetaY(L.l - 8, L.t + i * L.ch + (L.ch - 2) / 2, heatEsc(shortName(f.nombre))), 'heatmap-row-label')).join('');
  const rows = g.filas.map((f, i) => heatRow(f, i, g, L)).join('');
  const desc = `Tasa de paro por comunidad autónoma, del ${g.periodos[0] as string} al ${g.periodos[g.periodos.length - 1] as string}`;
  return (
    `<svg class="heat-svg" viewBox="0 0 ${n1(L.w)} ${n1(L.h)}" width="${n1(L.w)}" height="${n1(L.h)}" role="graphics-document" aria-roledescription="mapa de calor" aria-label="${desc}" data-testid="heatmap">` +
    `${ejeY(names, 'heatmap-axis-y')}${rows}${heatColLabels(g.periodos, L)}${heatCapas(g, L)}</svg>`
  );
}

/** Marca todos los elementos `<text>` de un fragmento con su `data-testid`. */
export function heatMark(texto: string, id: string): string {
  return texto.replace(/<text /g, `<text data-testid="${id}" `);
}

/**
 * Eje X con una etiqueta por trimestre («T1 2024»), todas marcadas: con sitio, horizontales bajo su columna; si no,
 * giradas −90° y unidas a su columna por una guía fina; en el modo más estrecho, las impares 56 px más abajo, para
 * que ninguna pise a la de al lado.
 */
export function heatColLabels(periodos: string[], L: HeatLayout): string {
  const base = L.t + L.gridH;
  if (L.modo === 0) return heatMark(ejeX(heatXMarks(periodos, base + 14, L), 'heatmap-axis-x'), 'heatmap-col-label');
  const textos = heatXMarks(periodos, base + 6, L).map((m, j) => {
    const x = n1(m.x);
    const y = n1(m.y + (L.modo - 1) * (j % 2) * 56);
    const guia = '<line class="heat-tick" x1="' + x + '" x2="' + x + '" y1="' + n1(base + 1) + '" y2="' + n1(Number(y) - 2) + '"/>';
    return guia + '<text data-testid="heatmap-col-label" class="rel-axis heat-axis-rot" x="' + x + '" y="' + y + '" transform="rotate(-90 ' + x + ' ' + y + ')">' + m.texto + '</text>';
  });
  return '<g data-testid="heatmap-axis-x">' + textos.join('') + '</g>';
}

/** Nombres unidos en una lista de lectura: «A», «A y B», «A, B y C». */
export function heatNames(lista: string[]): string {
  const ultimo = lista[lista.length - 1] ?? '';
  return lista.length < 2 ? ultimo : lista.slice(0, -1).join(', ') + ' y ' + ultimo;
}

/** Tabla de datos accesible: una fila por territorio y una columna por trimestre, con los mismos valores que la cuadrícula. */
export function heatTable(g: HeatGrid): string {
  const cols = g.periodos.map((p) => `<th scope="col" data-testid="heatmap-table-col">${p.slice(4)} ${p.slice(0, 4)}</th>`).join('');
  const rows = g.filas
    .map((f) => '<tr data-testid="heatmap-table-row"><th scope="row" data-testid="heatmap-table-row-label">' + heatEsc(shortName(f.nombre)) + '</th>' + f.valores.map((v) => '<td data-testid="heatmap-table-cell">' + (heatNum(v) ? heatValue(v) : 'sin dato') + '</td>').join('') + '</tr>')
    .join('');
  return (
    '<div class="heat-tabla-caja" role="region" aria-label="Tabla de datos de la tasa de paro" tabindex="0" data-testid="unemployment-table">' +
    `<table class="heat-tabla" data-testid="heatmap-table"><caption>Tasa de paro por comunidad autónoma y trimestre, en %</caption><thead><tr><th scope="col">Territorio</th>${cols}</tr></thead><tbody>${rows}</tbody></table></div>`
  );
}

/** Frase de conclusión: el territorio (o los empatados) con más y con menos paro en el último trimestre mostrado. */
export function heatConclusion(g: HeatGrid): string {
  const j = g.periodos.length - 1;
  const ult = g.filas.flatMap((f) => {
    const v = f.valores[j];
    return heatNum(v) ? [{ n: heatEsc(shortName(f.nombre)), v }] : [];
  });
  if (ult.length === 0) return '<span data-testid="conclusion">No hay datos de paro en el último trimestre mostrado.</span>';
  const hi = Math.max(...ult.map((u) => u.v));
  const lo = Math.min(...ult.map((u) => u.v));
  const quien = (v: number): string => heatNames(ult.filter((u) => u.v === v).map((u) => u.n));
  const p = g.periodos[j] as string;
  return `<span data-testid="conclusion">En ${p.slice(4)} ${p.slice(0, 4)}, el paro es más alto en <strong data-testid="conclusion-max">${quien(hi)}</strong> (${heatValue(hi)}) y más bajo en <strong data-testid="conclusion-min">${quien(lo)}</strong> (${heatValue(lo)}).</span>`;
}

/** Aviso de último dato bueno según el estado que acompaña a los datos (cabecera JSON); sin fallo, nada. */
export function heatAvisos(estado: unknown): string {
  const [t] = avisoFallo(leerEstado(estado) ?? {});
  return t === undefined ? '' : `<div data-testid="notice-last-good"><p class="notice rel-aviso" data-testid="heatmap-aviso"><span data-testid="aviso-datos">${t}</span></p></div>`;
}

/**
 * Aviso de dato no disponible: los territorios que no traen la tasa de algún trimestre mostrado, con esos trimestres
 * («Madrid (T4 2026)»); si no falta ninguno, nada.
 */
export function heatHuecos(g: HeatGrid): string {
  const faltan = g.filas.flatMap((f) => {
    const qs = g.periodos.filter((_, j) => !heatNum(f.valores[j])).map((p) => p.slice(4) + ' ' + p.slice(0, 4));
    return qs.length === 0 ? [] : [heatEsc(shortName(f.nombre)) + ' (' + qs.join(', ') + ')'];
  });
  return faltan.length === 0 ? '' : `<p class="notice rel-aviso" data-testid="heatmap-aviso">Dato no disponible en el INE: ${faltan.join('; ')}.</p>`;
}

/** Cuadrícula con solo los territorios `idx` (posiciones) y los trimestres de la posición `i` a la `j`; mínimo y máximo de lo mostrado. */
export function heatFilter(g: HeatGrid, idx: number[], i: number, j: number): HeatGrid {
  const filas = g.filas.filter((_, k) => idx.includes(k)).map((f) => ({ nombre: f.nombre, valores: f.valores.slice(i, j + 1) }));
  const shown = filas.flatMap((f) => f.valores.filter(heatNum));
  return { periodos: g.periodos.slice(i, j + 1), filas, min: shown.length === 0 ? 0 : Math.min(...shown), max: shown.length === 0 ? 0 : Math.max(...shown) };
}

/** Qué falla en el filtro (vacío si es válido): sin territorios, o inicio del rango posterior al fin. */
export function heatMensaje(sel: HeatSel): string {
  if (sel.idx.length === 0 && (sel.territorio ?? '') === '') return 'Elige al menos 1 territorio.';
  return sel.desde > sel.hasta ? 'Rango no válido: el inicio es posterior al fin.' : '';
}

/**
 * Controles del filtro: una casilla por territorio, dos listas de trimestres (inicio y fin, cada opción con su código de
 * trimestre, el mismo que va a la dirección), con `desde` y `hasta` elegidos y, si se da `territorio` (en la página propia
 * de la cuadrícula), la lista de un territorio («Todos», cadena vacía, o uno) con él elegido.
 */
export function heatControls(g: HeatGrid, desde: number, hasta: number, marcadas?: number[], territorio?: string): string {
  const checks = g.filas.map((f, k) => `<label><input type="checkbox" value="${k}"${marcadas === undefined || marcadas.includes(k) ? ' checked' : ''}> ${heatEsc(shortName(f.nombre))}</label>`).join('');
  const opts = (sel: number): string => g.periodos.map((p, k) => `<option value="${p}"${k === sel ? ' selected' : ''}>${p.slice(4)} ${p.slice(0, 4)}</option>`).join('');
  const nombres = ['', ...g.filas.map((f) => heatEsc(shortName(f.nombre)))];
  const terr = nombres.map((n) => `<option value="${n}"${n === territorio ? ' selected' : ''}>${n === '' ? 'Todos' : n}</option>`).join('');
  const lista = territorio === undefined ? '' : `<label>Territorio <select data-testid="filtro-territorio">${terr}</select></label>`;
  return (
    `<fieldset class="heat-campo"><legend>Territorios</legend><div class="heat-checks" data-testid="territory-filter">${checks}</div></fieldset>` +
    `<div class="heat-rango"><label data-testid="filtro-cambio-calor">Desde <select data-testid="filtro-periodo">${opts(desde)}</select></label>` +
    `<label>Hasta <select data-testid="filtro-tramo">${opts(hasta)}</select></label>` +
    lista +
    '<button type="button" class="rel-toggle heat-aplicar" data-testid="heatmap-apply">Aplicar filtro</button></div>'
  );
}

/**
 * Lo elegido ahora en los controles: casillas marcadas (por posición), las dos listas de trimestres (su posición en
 * `periodos`) y, si la hay y no es «Todos», la lista del territorio.
 */
export function heatLeerSel(filtros: HeatFiltros, periodos: string[]): HeatSel {
  const idx: number[] = [];
  Array.from(filtros.querySelectorAll('[data-testid="territory-filter"] input')).forEach((c, k) => {
    if (c.checked === true) idx.push(k);
  });
  const [desde, hasta, terr] = Array.from(filtros.querySelectorAll('select'), (l) => l.value);
  const sel: HeatSel = { idx, desde: periodos.indexOf(desde as string), hasta: periodos.indexOf(hasta as string) };
  if (terr !== undefined) sel.territorio = terr;
  return sel;
}

/** Filas que se ven: la del territorio elegido en su lista o, sin él, las marcadas en las casillas. */
export function heatFilas(full: HeatGrid, sel: HeatSel): number[] {
  const k = full.filas.findIndex((f) => shortName(f.nombre) === sel.territorio);
  return k < 0 ? sel.idx : [k];
}

/** Cuadrícula de lo elegido; con el inicio después del fin, el tramo entre los dos. */
export function heatAplicar(full: HeatGrid, sel: HeatSel): HeatGrid {
  return heatFilter(full, heatFilas(full, sel), Math.min(sel.desde, sel.hasta), Math.max(sel.desde, sel.hasta));
}

/**
 * Lo elegido en la dirección (`paro_territorio` repetido, `paro_desde`, `paro_hasta` y, con la lista de un territorio,
 * `territorio`); lo que no existe se ignora y queda lo de partida («Todos» en el territorio).
 */
export function heatDesdeUrl(search: string | undefined, full: HeatGrid, conTerritorio = false): HeatSel {
  const p = new URLSearchParams(search);
  const ult = full.periodos.length - 1;
  const pos = (v: string | null, otro: number): number => {
    const k = full.periodos.indexOf(v as string);
    return k < 0 ? otro : k;
  };
  const nombres = p.getAll('paro_territorio');
  const idx = full.filas.flatMap((f, k) => (nombres.includes(shortName(f.nombre)) ? [k] : []));
  const sel: HeatSel = { idx: idx.length === 0 ? full.filas.map((_, k) => k) : idx, desde: pos(p.get('paro_desde'), Math.max(0, ult - 11)), hasta: pos(p.get('paro_hasta'), ult) };
  if (conTerritorio) sel.territorio = full.filas.map((f) => shortName(f.nombre)).find((n) => n === p.get('territorio')) ?? '';
  return sel;
}

/** ¿Es la página propia de la cuadrícula (la que tiene la lista de un territorio)? */
export function heatConTerritorio(doc: HeatDoc): boolean {
  return doc.getElementById('vista-calor') !== null;
}

/** Escribe en la dirección lo elegido (sin recargar): los territorios marcados solo si no son todos, el elegido en su lista si lo hay, y el tramo siempre. */
export function heatGuardar(win: HeatWin, full: HeatGrid, sel: HeatSel): void {
  if (win.location === undefined || win.history === undefined) return;
  const p = new URLSearchParams(win.location.search);
  p.delete('paro_territorio');
  if (sel.idx.length < full.filas.length) sel.idx.forEach((k) => p.append('paro_territorio', shortName((full.filas[k] as { nombre: string }).nombre)));
  p.set('paro_desde', full.periodos[sel.desde] as string);
  p.set('paro_hasta', full.periodos[sel.hasta] as string);
  if (sel.territorio === '') p.delete('territorio');
  else if (sel.territorio !== undefined) p.set('territorio', sel.territorio);
  win.history.pushState(null, '', `${win.location.pathname}?${p.toString()}${win.location.hash}`);
}

/**
 * Pone los controles del filtro (si la página tiene su hueco) con lo de la dirección (o los últimos 12 trimestres): cada
 * cambio se escribe en la dirección (también uno que no vale, para que la dirección diga siempre lo elegido) y, si vale,
 * se aplica (`aplica`); si no vale, se explica y se conserva la última cuadrícula aplicada. El botón «Aplicar filtro» también aplica.
 */
export function heatConectar(doc: HeatDoc, full: HeatGrid, aplica: (sel: HeatSel) => void, win?: HeatWin): void {
  const filtros = doc.getElementById('heat-filtros') as HeatFiltros | null;
  if (filtros === null || !('addEventListener' in filtros)) return;
  const ini = heatDesdeUrl(win?.location?.search, full, heatConTerritorio(doc));
  filtros.innerHTML = heatControls(full, ini.desde, ini.hasta, ini.idx, ini.territorio);
  const mensaje = doc.getElementById('heat-mensaje');
  const revisa = (): HeatSel | null => {
    const sel = heatLeerSel(filtros, full.periodos);
    const texto = heatMensaje(sel);
    if (mensaje !== null) {
      mensaje.innerHTML = texto;
      mensaje.hidden = texto === '';
    }
    if (win !== undefined) heatGuardar(win, full, sel);
    return texto === '' ? sel : null;
  };
  const intenta = (sel: HeatSel | null): void => {
    if (sel !== null) aplica(sel);
  };
  filtros.addEventListener('change', () => intenta(revisa()));
  filtros.addEventListener('click', (ev) => intenta((ev?.target as { tagName?: string } | null | undefined)?.tagName === 'BUTTON' ? revisa() : null));
}

/** Tasa con coma decimal, un decimal y « %»: 11.24 → «11,2 %». */
export function heatComa(v: number): string {
  return v.toFixed(1).replace('.', ',') + ' %';
}

/** Celdas de la interacción: una capa transparente por celda, con su posición (desde 1), su dato y su resaltado. */
export function heatCapas(g: HeatGrid, L: HeatLayout): string {
  const rects = g.filas.flatMap((f, i) =>
    f.valores.map((v, j) => {
      const box = `x="${n1(L.l + j * L.cw)}" y="${n1(L.t + i * L.ch)}" width="${n1(L.cw - 2)}" height="${n1(L.ch - 2)}"`;
      const at = `data-row="${i + 1}" data-col="${j + 1}" data-territory="${heatEsc(f.nombre)}" data-period="${g.periodos[j] as string}" data-value="${v === undefined ? '' : v}"`;
      return `<rect class="heat-capa" data-testid="paro-cell" ${at} data-highlighted="false" data-active="false" ${box}/>`;
    }),
  );
  const ind = '<rect class="heat-indicador" data-testid="paro-focus-indicator" display="none" x="0" y="0" width="1" height="1" fill="none"/>';
  return `<g>${rects.join('')}</g>${ind}`;
}

/** Cuadrícula enfocable: el SVG, con sus capas, y el rótulo del valor de la celda señalada (oculto hasta señalar una). */
export function heatFoco(svg: string, g: HeatGrid): string {
  const tip = '<div class="heat-valor" data-testid="paro-cell-value" role="status" style="pointer-events:none" hidden></div>';
  return `<div class="heat-foco" tabindex="0" role="group" aria-label="Celdas de la tasa de paro: usa las flechas para moverte" data-testid="paro-grid" data-rows="${g.filas.length}" data-cols="${g.periodos.length}">${svg}${tip}</div>`;
}

/** Estado de la interacción: celda señalada (fila y columna desde 1), si se ve y si la cuadrícula tiene el foco. */
export interface HeatEstado {
  r: number;
  c: number;
  on: boolean;
  focus: boolean;
}

/** Lo que se usa de un elemento de la cuadrícula interactiva. */
export interface HeatEl {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  querySelector(sel: string): HeatEl | null;
  querySelectorAll(sel: string): ArrayLike<HeatEl>;
  getBoundingClientRect?(): { left: number; top: number; bottom: number; width: number };
  textContent: string | null;
  hidden?: boolean;
  offsetWidth?: number;
  style?: { left: string; top: string };
}

/** Texto del valor de una celda: territorio, trimestre y tasa. */
export function heatTexto(cell: HeatEl): string {
  const raw = cell.getAttribute('data-value');
  const tasa = raw === null || raw === '' ? 'sin dato' : heatComa(Number(raw));
  return `${cell.getAttribute('data-territory') as string}, ${cell.getAttribute('data-period') as string}: ${tasa}`;
}

/** Resalta la fila y la columna señaladas (o nada) y marca la celda activa por teclado. */
export function heatMarcar(grid: HeatEl, s: HeatEstado): void {
  const cells = grid.querySelectorAll('[data-testid="paro-cell"]');
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i] as HeatEl;
    const fila = Number(cell.getAttribute('data-row')) === s.r;
    const col = Number(cell.getAttribute('data-col')) === s.c;
    cell.setAttribute('data-highlighted', String(s.on && (fila || col)));
    cell.setAttribute('data-active', String(s.on && s.focus && fila && col));
  }
}

/** Coloca el rótulo del valor bajo la celda sin salirse de la cuadrícula. */
export function heatColocar(tip: HeatEl, cell: HeatEl, caja: HeatEl): void {
  const a = cell.getBoundingClientRect?.();
  const b = caja.getBoundingClientRect?.();
  if (a === undefined || b === undefined || tip.style === undefined) return;
  const ancho = tip.offsetWidth ?? 0;
  const left = Math.max(0, Math.min(a.left - b.left, b.width - ancho));
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(a.bottom - b.top + 4)}px`;
}

/** Muestra el indicador de foco sobre `cell` solo con el foco en la cuadrícula; si no hay celda, lo esconde. */
export function heatIndicador(ind: HeatEl | null, cell: HeatEl | null, focus: boolean): void {
  if (ind === null) return;
  ind.setAttribute('display', cell !== null && focus ? 'inline' : 'none');
  if (cell === null) return;
  for (const k of ['x', 'y', 'width', 'height']) ind.setAttribute(k, cell.getAttribute(k) as string);
}

/** Muestra (o esconde) el valor de la celda señalada y el indicador de foco sobre ella. */
export function heatMostrar(grid: HeatEl, s: HeatEstado): void {
  const tip = grid.querySelector('[data-testid="paro-cell-value"]');
  const caja = grid.querySelector('[data-testid="paro-grid"]');
  const cell = s.on ? grid.querySelector(`[data-testid="paro-cell"][data-row="${s.r}"][data-col="${s.c}"]`) : null;
  heatIndicador(grid.querySelector('[data-testid="paro-focus-indicator"]'), cell, s.focus);
  if (tip === null) return;
  tip.hidden = cell === null;
  if (cell === null) return;
  tip.textContent = heatTexto(cell);
  if (caja !== null) heatColocar(tip, cell, caja);
}

/** Pinta el estado: resaltado, valor e indicador. */
export function heatPintar(grid: HeatEl, s: HeatEstado): void {
  heatMarcar(grid, s);
  heatMostrar(grid, s);
}

/** Mueve la celda activa una posición con la flecha `key`, sin salir de `rows` × `cols`; devuelve si era una flecha. */
export function heatMover(s: HeatEstado, key: string, rows: number, cols: number): boolean {
  const d: Record<string, number[]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  const m = d[key];
  if (m === undefined) return false;
  s.r = Math.min(rows, Math.max(1, s.r + (m[0] as number)));
  s.c = Math.min(cols, Math.max(1, s.c + (m[1] as number)));
  s.on = true;
  return true;
}

/** Conecta ratón, toque y teclado a la cuadrícula `grid` (una vez; sobrevive a los redibujados). */
export function heatInteractuar(grid: HeatEl & { addEventListener(type: string, fn: (e: HeatEvento) => void): void }): void {
  // Al empezar no hay celda señalada ni foco (un mismo valor: el estado de partida es uno solo).
  const inicio = false;
  const s: HeatEstado = { r: 1, c: 1, on: inicio, focus: inicio };
  const señalar = (e: HeatEvento): void => {
    const t = e.target as HeatEl | undefined;
    if (t === undefined || t.getAttribute('data-testid') !== 'paro-cell') return;
    s.r = Number(t.getAttribute('data-row'));
    s.c = Number(t.getAttribute('data-col'));
    s.on = true;
    heatPintar(grid, s);
  };
  const quitar = (): void => {
    s.on = false;
    heatPintar(grid, s);
  };
  grid.addEventListener('mouseover', señalar);
  grid.addEventListener('click', señalar);
  grid.addEventListener('mouseleave', quitar);
  grid.addEventListener('focusin', () => {
    s.focus = true;
    s.on = true;
    heatPintar(grid, s);
  });
  grid.addEventListener('focusout', () => {
    s.focus = false;
    s.r = 1;
    s.c = 1;
    quitar();
  });
  grid.addEventListener('keydown', (e) => {
    const caja = grid.querySelector('[data-testid="paro-grid"]');
    if (caja === null || !heatMover(s, e.key as string, Number(caja.getAttribute('data-rows')), Number(caja.getAttribute('data-cols')))) return;
    (e.preventDefault as () => void)();
    heatPintar(grid, s);
  });
}

/**
 * Pide la consulta «comparar territorios» (`url`, relativa a la página) y dibuja la cuadrícula al ancho de su caja
 * (también al cambiar el ancho), con el aviso de la descarga si lo hay; si falla, lo dice.
 */
export async function mountHeatmap(doc: HeatDoc, load: (url: string) => Promise<unknown>, win: HeatWin, estado: () => unknown, url = 'comparar/paro-ccaa.json'): Promise<void> {
  const grid = doc.getElementById('heat-grid');
  if (grid === null) return;
  const avisos = doc.getElementById('heat-avisos');
  try {
    const full = heatGrid(await load(url), 1000);
    const ini = heatDesdeUrl(win.location?.search, full, heatConTerritorio(doc));
    let g = heatAplicar(full, ini);
    const caja = doc.getElementById('heat-leyenda');
    const draw = (): void => {
      const ancho = grid.clientWidth ?? 0;
      grid.innerHTML = heatFoco(heatSvg(g, ancho), g);
      if (caja !== null) caja.innerHTML = heatLegendSvg(g, ancho);
    };
    if (typeof (grid as { addEventListener?: unknown }).addEventListener === 'function') heatInteractuar(grid as unknown as Parameters<typeof heatInteractuar>[0]);
    const tabla = doc.getElementById('heat-tabla');
    const frase = doc.getElementById('heat-conclusion');
    const pinta = (): void => {
      draw();
      if (tabla !== null) tabla.innerHTML = heatTable(g);
      if (frase !== null) frase.innerHTML = heatConclusion(g);
    };
    pinta();
    if (avisos !== null) avisos.innerHTML = heatAvisos(estado()) + heatHuecos(g);
    heatConectar(doc, full, (sel) => {
      g = heatAplicar(full, sel);
      pinta();
    }, win);
    win.addEventListener('resize', draw);
  } catch {
    grid.innerHTML = '<p class="notice">No se han podido cargar los datos de la tasa de paro. Vuelve a intentarlo más tarde.</p>';
  }
}

/** Un elemento de la portada: además de su contenido, se puede insertar HTML justo antes de él. */
export interface HeatNodoPortada extends HeatNodo {
  insertAdjacentHTML(position: 'beforebegin', html: string): void;
}

/** Lo que el mapa de calor de la portada usa del documento: buscar por id y selector, la cabecera y <main>. */
export interface HeatDocPortada extends HeatDoc, DocRelaciones {
  getElementById(id: string): HeatNodoPortada | null;
  head: Insertable & DocRelaciones['head'];
}

/**
 * Lo que añade el mapa de calor a la portada (hoja y bloque), de dónde lee sus datos (`url`, relativa a la portada) y la
 * sección «Relaciones» común donde va el bloque (src/relaciones-portada.ts).
 */
export interface PiezasCalor extends PiezasPortada {
  readonly url: string;
  readonly seccion: MarcoRelaciones;
}

/**
 * Mapa de calor de la portada: añade su hoja a la cabecera y su bloque a la sección «Relaciones» común (`enRelaciones`,
 * que la crea si aún no está, justo antes de la sección del IPC), y lo rellena con la consulta «comparar territorios».
 * Sin <main> no hace nada.
 */
export async function montarCalor(doc: HeatDocPortada, piezas: PiezasCalor, load: (url: string) => Promise<unknown>, win: HeatWin, estado: () => unknown): Promise<void> {
  if (doc.querySelector('main') === null) return;
  doc.head.insertAdjacentHTML('beforeend', piezas.estilo);
  enRelaciones(doc, piezas.seccion, 'relaciones-calor', piezas.html);
  await mountHeatmap(doc, load, win, estado, piezas.url);
}

/** Funciones que forman el script de la página, en orden. */
export const CLIENT_FUNCTIONS = [n1, monthLabel, monthDe, decimal, signed, isPunto, puntos, conclusion, pointLabel, datosHtml, dmy, cambioText, leerEstado, avisoFallo, avisoCambios, avisos, avisosHtml, avisosMarcados, marcasHtml, tipText, tipLeft, highlightHtml, destinoFlecha, interactuar, conectarEtiqueta, tramo, opcionesHtml, conectarTramo, niceStep, ticksIn, yTicks, xLabels, xText, frame, tickText, ejeX, etiquetaY, ejeY, leyenda, datoTexto, chart, peak, tableRows, toggle, mount];

/**
 * Lee un fichero del mismo sitio (ruta relativa a la página) y guarda el estado de la descarga que lo acompaña;
 * cualquier respuesta que no sea 2xx es un error.
 */
export const LOADER = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);window.ipcEstado=r.headers.get('x-ipc-estado');return r.json()})}";

const BOOT = `mount(document,${LOADER},window);`;

/** Cada función va en su propia línea. */
const LINE = '\n';

/** Script de la página «Relaciones» (/relaciones.js). */
export const CLIENT_SCRIPT = scriptOf(CLIENT_FUNCTIONS, BOOT) + HISTORIAL_SNIPPET + REGISTRO_SNIPPET;

/** Texto de una función para el script: el suyo, con cada nombre importado como su nombre sin más (así se llama en el script). */
export function fuenteDe(f: (...args: never[]) => unknown): string {
  return String(f).replace(IMPORTADO, '$1');
}

/** Script autocontenido: las funciones, cada una en su línea, y la llamada que lo arranca. */
export function scriptOf(functions: ReadonlyArray<(...args: never[]) => unknown>, boot: string): string {
  return `(function(){\n${functions.map(fuenteDe).join(LINE)}\n${boot}})();\n`;
}
