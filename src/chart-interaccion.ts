/// <reference lib="dom" />
import { cifraExp } from './explorador-view.js';

/**
 * Interacción compartida del sistema de gráficos: cuadro de valores (ratón, dedo y foco), foco punto a punto con el
 * teclado, anuncio a tecnologías de apoyo y respeto a prefers-reduced-motion. Cualquier gráfico que dibuje elementos
 * `data-testid="chart-point"` (con `data-label`, `data-a` y `data-b`) dentro de una figura `.exp-chart` con su tabla de
 * datos la obtiene sin código propio: `activarChart` observa la raíz y prepara cada figura que aparece.
 *
 * Cada función es autocontenida (solo usa otras de esta lista y `cifraExp`): se publican tal cual como script.
 */

/** Elemento del DOM que usa la interacción (el mínimo). */
export type ElChart = Element & HTMLElement;

/** Marca de prueba del contenedor según el tipo de gráfico. */
export function marcaChart(tipo: string | null): string {
  if (tipo === 'dispersion') return 'chart-scatter';
  return tipo === 'lineas' ? 'chart-lines' : 'chart-demo';
}

/** Texto de un punto: territorio o periodo y los valores de A y de B, con el formato de la tabla de datos. */
export function textoChart(p: Element, nombreA: string, nombreB: string): string {
  const a = cifraExp(Number(p.getAttribute('data-a')));
  const b = cifraExp(Number(p.getAttribute('data-b')));
  return `${p.getAttribute('data-label')}: ${nombreA} ${a}; ${nombreB} ${b}`;
}

/** Los puntos de un contenedor, en el orden del documento. */
export function puntosChart(caja: Element): ElChart[] {
  return Array.from(caja.querySelectorAll<ElChart>('[data-testid="chart-point"]'));
}

/** Cuadro de valores y región de anuncio de un contenedor ya preparado. */
export function partesChart(caja: Element): { tip: ElChart; anuncio: ElChart } {
  return {
    tip: caja.querySelector<ElChart>('[data-testid="chart-tooltip"]') as ElChart,
    anuncio: caja.querySelector<ElChart>('[data-testid="chart-announcer"]') as ElChart,
  };
}

/** Prepara una figura: envuelve en su contenedor, añade cuadro y anuncio y deja cada punto enfocable y con nombre accesible. */
export function prepararChart(fig: Element): void {
  const doc = fig.ownerDocument;
  const cabeceras = Array.from(fig.querySelectorAll('thead th'), (th) => String(th.textContent));
  const caja = doc.createElement('div');
  caja.className = 'chart-caja';
  caja.setAttribute('data-testid', marcaChart(fig.getAttribute('data-chart-type')));
  fig.setAttribute('data-chart-listo', 'true');
  fig.parentNode?.insertBefore(caja, fig);
  caja.appendChild(fig);
  caja.insertAdjacentHTML('beforeend', '<div class="chart-tip" data-testid="chart-tooltip" aria-hidden="true" hidden></div><div class="chart-anuncio" data-testid="chart-announcer" role="status" aria-live="polite"></div>');
  for (const p of puntosChart(caja)) {
    const texto = textoChart(p, cabeceras[1] ?? '', cabeceras[2] ?? '');
    p.setAttribute('tabindex', '0');
    p.setAttribute('role', 'img');
    p.setAttribute('aria-label', texto);
    p.setAttribute('data-texto', texto);
  }
}

/** Oculta el cuadro de valores de un contenedor y quita el resalte del punto. */
export function ocultarChart(caja: Element): void {
  partesChart(caja).tip.hidden = true;
  for (const p of puntosChart(caja)) p.classList.remove('chart-activo');
}

/** Muestra el cuadro de valores sobre `p` (o debajo si no cabe arriba) y anuncia su texto. */
export function mostrarChart(caja: Element, p: ElChart): void {
  ocultarChart(caja);
  const { tip, anuncio } = partesChart(caja);
  const texto = String(p.getAttribute('data-texto'));
  p.classList.add('chart-activo');
  tip.textContent = texto;
  tip.hidden = false;
  anuncio.textContent = texto;
  const c = caja.getBoundingClientRect();
  const r = p.getBoundingClientRect();
  const arriba = r.top - c.top - tip.offsetHeight - 8;
  const izquierda = r.left + r.width / 2 - c.left - tip.offsetWidth / 2;
  tip.style.left = `${Math.min(Math.max(izquierda, 0), Math.max(0, c.width - tip.offsetWidth))}px`;
  tip.style.top = `${arriba >= 0 ? arriba : r.top - c.top + r.height + 8}px`;
}

/** Punto (y su contenedor) al que pertenece el destino de un suceso, si es un punto de un gráfico preparado. */
export function puntoChart(destino: EventTarget | null): { p: ElChart; caja: ElChart } | null {
  const el = destino as Element | null;
  const p = typeof el?.closest === 'function' ? el.closest<ElChart>('[data-testid="chart-point"]') : null;
  const caja = p?.closest<ElChart>('.chart-caja');
  return p && caja ? { p, caja } : null;
}

/** Distancia al cuadrado del centro de `p` a (x, y), en píxeles de la pantalla. */
export function distChart(p: Element, x: number, y: number): number {
  const r = p.getBoundingClientRect();
  return (r.left + r.width / 2 - x) ** 2 + (r.top + r.height / 2 - y) ** 2;
}

/** Punto de `caja` cuyo centro queda más cerca de (x, y): el que se ha tocado aunque otro lo tape; `porDefecto` si empata. */
export function cercanoChart(caja: Element, x: number, y: number, porDefecto: ElChart): ElChart {
  let mejor = porDefecto;
  let menor = distChart(porDefecto, x, y);
  for (const p of puntosChart(caja)) {
    const d = distChart(p, x, y);
    if (d < menor) [mejor, menor] = [p, d];
  }
  return mejor;
}

/** Nuevo punto enfocado según la tecla: flechas al anterior o siguiente, Inicio y Fin a los extremos; undefined si no es de movimiento. */
export function destinoChart(tecla: string, i: number, n: number): number | undefined {
  const paso = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number | undefined>)[tecla];
  if (paso !== undefined) return Math.min(Math.max(i + paso, 0), n - 1);
  if (tecla === 'Home') return 0;
  return tecla === 'End' ? n - 1 : undefined;
}

/** Tecla pulsada sobre un punto: lo mueve al anterior o siguiente y lo enfoca (el foco lo muestra y anuncia). */
export function teclaChart(e: KeyboardEvent): void {
  const dato = puntoChart(e.target);
  if (dato === null) return;
  const puntos = puntosChart(dato.caja);
  const destino = destinoChart(e.key, puntos.indexOf(dato.p), puntos.length);
  if (destino === undefined) return;
  e.preventDefault();
  puntos[destino]?.focus();
}

/** Recuerda el punto elegido por un toque o clic (el más cercano al dedo) y le da el foco. */
export function tocadoChart(caja: Element, p: ElChart): void {
  caja.setAttribute('data-chart-toque', String(puntosChart(caja).indexOf(p)));
  p.focus();
}

/** Documento de un suceso: el del elemento que lo recibe, o el propio documento si el suceso le llega a él. */
export function docChart(e: Event): Document {
  const n = e.target as Node;
  return n.ownerDocument ?? (n as Document);
}

/** Olvida los puntos elegidos por toque: el gesto terminó (clic, cancelación) o se usa el teclado. */
export function soltarChart(e: Event): void {
  for (const c of Array.from(docChart(e).querySelectorAll('.chart-caja[data-chart-toque]'))) c.removeAttribute('data-chart-toque');
}

/**
 * Foco en un punto. Si llega durante un toque o clic sobre otro punto (el navegador enfoca el que queda encima), el
 * foco vuelve al elegido por el gesto y el cuadro sigue mostrando ese.
 */
export function enfocadoChart(caja: Element, p: ElChart): void {
  const i = caja.getAttribute('data-chart-toque');
  const elegido = (i === null ? undefined : puntosChart(caja)[Number(i)]) ?? p;
  mostrarChart(caja, elegido);
  elegido.focus();
}

/** Suceso fuera de cualquier punto: un toque o clic fuera oculta todos los cuadros. */
export function fueraChart(e: Event): void {
  if (e.type !== 'pointerdown') return;
  for (const t of Array.from(docChart(e).querySelectorAll('.chart-caja'))) ocultarChart(t);
}

/** Salida de un punto: el foco que sale o el ratón que se va lo ocultan; el dedo que se levanta no. */
export function salidaChart(e: Event, caja: Element): void {
  if (e.type === 'focusout' || (e as PointerEvent).pointerType === 'mouse') ocultarChart(caja);
}

/** Ratón o dedo sobre un punto: muestra el más cercano al puntero y, si es un toque o clic, lo recuerda y lo enfoca. */
export function gestoChart(e: PointerEvent, p: ElChart, caja: ElChart): void {
  const { clientX: x, clientY: y } = e;
  const puntero = typeof x === 'number' && typeof y === 'number';
  const elegido = puntero ? cercanoChart(caja, x, y, p) : p;
  if (e.type === 'pointerdown') tocadoChart(caja, elegido);
  mostrarChart(caja, elegido);
}

/** Sucesos del puntero y del foco sobre los puntos: ratón (pasar), dedo (tocar) y teclado (foco). */
export function punteroChart(e: Event): void {
  const dato = puntoChart(e.target);
  if (dato === null) fueraChart(e);
  else if (e.type === 'pointerout' || e.type === 'focusout') salidaChart(e, dato.caja);
  else if (e.type === 'focusin') enfocadoChart(dato.caja, dato.p);
  else gestoChart(e as PointerEvent, dato.p, dato.caja);
}

/** Prepara las figuras nuevas de `raiz` (las que dibuja el script al cambiar los datos). */
export function prepararNuevas(raiz: Element): void {
  for (const f of Array.from(raiz.querySelectorAll('.exp-chart:not([data-chart-listo])'))) prepararChart(f);
}

/** Activa la interacción compartida en `raiz`: prepara sus figuras (ahora y cada vez que cambian) y escucha los sucesos. */
export function activarChart(raiz: Element): void {
  const doc = raiz.ownerDocument;
  prepararNuevas(raiz);
  new MutationObserver(() => prepararNuevas(raiz)).observe(raiz, { childList: true, subtree: true });
  for (const t of ['pointerover', 'pointermove', 'pointerout', 'pointerdown', 'focusin', 'focusout']) doc.addEventListener(t, punteroChart);
  for (const t of ['click', 'pointercancel', 'keydown']) doc.addEventListener(t, soltarChart);
  doc.addEventListener('keydown', teclaChart);
}

/** Funciones del script, en orden (las de la interacción compartida). */
export const CHART_FUNCTIONS = [marcaChart, textoChart, puntosChart, partesChart, prepararChart, ocultarChart, mostrarChart, puntoChart, distChart, cercanoChart, destinoChart, teclaChart, tocadoChart, docChart, soltarChart, enfocadoChart, fueraChart, salidaChart, gestoChart, punteroChart, prepararNuevas, activarChart];

/**
 * Hoja de la interacción compartida: cuadro de valores, anuncio (visible solo para tecnologías de apoyo), foco visible,
 * solo los puntos reciben el puntero (líneas y marcas decorativas dibujadas encima no lo tapan) y
 * sin animaciones ni transiciones con prefers-reduced-motion: reduce. Solo usa tokens de la página.
 */
export const CHART_STYLE =
  '<style>.chart-caja{position:relative;min-width:0}.chart-tip{position:absolute;z-index:1;pointer-events:none;width:max-content;max-width:100%;background:var(--color-text);color:var(--color-bg);font-variant-numeric:tabular-nums;font-weight:700;border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2)}.chart-tip[hidden]{display:none}' +
  '.chart-anuncio{position:absolute;inline-size:var(--border-width);block-size:var(--border-width);overflow:hidden;clip-path:inset(50%);white-space:nowrap}' +
  '[data-testid="chart-point"]{cursor:pointer;outline:none}[data-testid="chart-point"]:focus-visible,[data-testid="chart-point"].chart-activo{stroke:var(--color-accent);stroke-width:calc(var(--border-width) * 3)}' +
  '.chart-caja svg *{pointer-events:none}.chart-caja [data-testid="chart-point"],.chart-caja [data-testid="chart-point"] *{pointer-events:auto}' +
  '.exp-vistas{display:flex;flex-wrap:wrap;gap:var(--space-2)}.exp-vista{font:inherit;color:var(--color-text);background:var(--color-bg);border:var(--border-width) solid var(--color-border);border-radius:var(--radius-md);padding-block:var(--space-2);padding-inline:var(--space-3);cursor:pointer}.exp-vista:focus-visible{outline:calc(var(--border-width) * 3) solid var(--color-accent);outline-offset:var(--border-width)}' +
  '@media (prefers-reduced-motion:reduce){.chart-caja,.chart-caja *{animation:none;transition:none}}</style>';
