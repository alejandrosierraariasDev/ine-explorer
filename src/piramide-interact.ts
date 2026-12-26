import type { GrupoEdad, Piramide } from './piramide.js';
import { pirNum, pirTexto } from './piramide-view.js';

/**
 * Interacción de la pirámide: al señalar un grupo de edad (ratón, toque o flechas del teclado) se resalta su fila y se
 * muestra un recuadro con los cuatro valores exactos. Se añade sobre el marcado ya montado (no lo cambia), y como el
 * resto del script, sus funciones no usan nada de fuera salvo otras funciones de la misma lista.
 */

/** Evento mínimo que usan los manejadores. */
export interface PirEvento {
  target: PirEl | null;
  key?: string;
  preventDefault(): void;
}

/** Elemento mínimo del DOM que usa la interacción. */
export interface PirEl {
  isConnected: boolean;
  offsetTop: number;
  offsetHeight: number;
  innerHTML: string;
  textContent: string | null;
  className: string;
  style: { top: string };
  classList: { add(c: string): void; remove(c: string): void };
  setAttribute(n: string, v: string): void;
  querySelector(s: string): PirEl | null;
  querySelectorAll(s: string): ArrayLike<PirEl>;
  closest(s: string): PirEl | null;
  contains(o: unknown): boolean;
  appendChild(c: PirEl): unknown;
  addEventListener(t: string, f: (e: PirEvento) => void): void;
  remove(): void;
}

/** Documento mínimo de la interacción: el del montaje, con los datos que este deja en `pirDatos`. */
export interface PirDocI {
  pirDatos?: Piramide;
  head: { insertAdjacentHTML(position: 'beforeend', html: string): void };
  body: unknown;
  querySelector(selector: string): PirEl | null;
  createElement(tag: string): PirEl;
  addEventListener(t: string, f: (e: PirEvento) => void): void;
}

export interface PirObsI {
  observe(target: unknown, options: { childList: boolean; subtree: boolean }): void;
  disconnect(): void;
}

export interface PirWinI {
  MutationObserver: new (callback: () => void) => PirObsI;
}

/** Fila de un grupo y sus datos. */
export interface PirItem {
  g: GrupoEdad;
  fila: PirEl;
}

/** Estado de la interacción: el grupo señalado (-1: ninguno). */
export interface PirCtx {
  raiz: PirEl;
  panel: PirEl;
  items: PirItem[];
  anios: [number, number];
  actual: number;
}

/** Un valor del recuadro: sexo, año y cifra exacta. */
export function pirValor(sexo: string, anio: number, v: number): string {
  return `<li class="pir-valor" data-testid="piramide-valor">${sexo} ${anio}: <span class="pir-cifra" data-testid="piramide-valor-cifra">${pirNum(v)}</span></li>`;
}

/** Contenido del recuadro: el grupo y sus cuatro valores (hombres y mujeres del primer año, y del último). */
export function pirValoresHtml(g: GrupoEdad, anios: [number, number]): string {
  return (
    `<strong class="pir-valores-grupo" data-testid="piramide-valores-grupo">${pirTexto(g.grupo)}</strong><ul class="pir-valores-lista">` +
    pirValor('Hombres', anios[0], g.hombres[0]) +
    pirValor('Mujeres', anios[0], g.mujeres[0]) +
    pirValor('Hombres', anios[1], g.hombres[1]) +
    pirValor('Mujeres', anios[1], g.mujeres[1]) +
    '</ul>'
  );
}

/** Los grupos de los datos con su fila (las filas van de la edad mayor a la menor). */
export function pirItems(datos: Piramide, filas: ArrayLike<PirEl>): PirItem[] {
  const todas = Array.from(filas);
  return datos.grupos.flatMap((g) => {
    const fila = todas.find((f) => (f.querySelector('.pir-edad')?.textContent ?? '') === pirTexto(g.grupo));
    return fila === undefined ? [] : [{ g, fila }];
  });
}

/** Coloca el recuadro justo debajo de la fila señalada, o encima si abajo no cabe. */
export function pirColocar(ctx: PirCtx, fila: PirEl): void {
  const alto = ctx.panel.offsetHeight;
  const debajo = fila.offsetTop + fila.offsetHeight + 4;
  const cabe = debajo + alto <= ctx.raiz.offsetHeight;
  ctx.panel.style.top = `${cabe ? debajo : Math.max(0, fila.offsetTop - alto - 4)}px`;
}

/** Quita el resalte y el recuadro. */
export function pirLimpiar(ctx: PirCtx): void {
  const previo = ctx.items[ctx.actual];
  if (previo !== undefined) previo.fila.classList.remove('pir-activo');
  ctx.panel.remove();
  ctx.actual = -1;
}

/** Señala el grupo `i`: solo él queda resaltado y el recuadro enseña sus valores. */
export function pirSeleccionar(ctx: PirCtx, i: number): void {
  const item = ctx.items[i];
  if (item === undefined || i === ctx.actual) return;
  const previo = ctx.items[ctx.actual];
  if (previo !== undefined) previo.fila.classList.remove('pir-activo');
  item.fila.classList.add('pir-activo');
  ctx.panel.innerHTML = pirValoresHtml(item.g, ctx.anios);
  if (!ctx.panel.isConnected) ctx.raiz.appendChild(ctx.panel);
  ctx.actual = i;
  pirColocar(ctx, item.fila);
}

/** Grupo al que apunta el evento (-1 si no apunta a ninguno). */
export function pirIndice(ctx: PirCtx, e: PirEvento): number {
  const fila = e.target === null ? null : e.target.closest('.pir-fila');
  return ctx.items.findIndex((it) => it.fila === fila);
}

/** Ratón o toque sobre un grupo. */
export function pirApuntar(ctx: PirCtx, e: PirEvento): void {
  const i = pirIndice(ctx, e);
  if (i >= 0) pirSeleccionar(ctx, i);
}

/** Flechas: derecha, el grupo siguiente; izquierda, el anterior; en los extremos se queda donde está. */
export function pirTecla(ctx: PirCtx, e: PirEvento): void {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault();
  if (ctx.actual < 0) return pirSeleccionar(ctx, 0);
  const paso = e.key === 'ArrowRight' ? 1 : -1;
  pirSeleccionar(ctx, Math.min(ctx.items.length - 1, Math.max(0, ctx.actual + paso)));
}

/** Foco de teclado en la pirámide: si no hay grupo señalado, el primero. */
export function pirFoco(ctx: PirCtx): void {
  if (ctx.actual < 0) pirSeleccionar(ctx, 0);
}

/** Un toque fuera de la pirámide la deja sin señalar. */
export function pirFuera(ctx: PirCtx, e: PirEvento): void {
  if (!ctx.raiz.contains(e.target)) pirLimpiar(ctx);
}

/** Hace la pirámide interactiva: un solo punto de tabulación y los manejadores de ratón, toque y teclado. */
export function pirActivar(doc: PirDocI, raiz: PirEl, datos: Piramide, estilo: string): void {
  doc.head.insertAdjacentHTML('beforeend', estilo);
  const panel = doc.createElement('div');
  panel.className = 'pir-valores';
  panel.setAttribute('data-testid', 'piramide-valores');
  panel.setAttribute('role', 'status');
  const ctx: PirCtx = { raiz, panel, items: pirItems(datos, raiz.querySelectorAll('.pir-fila')), anios: datos.anios, actual: -1 };
  ctx.items.forEach((it) => it.fila.setAttribute('data-testid', 'piramide-grupo'));
  raiz.setAttribute('tabindex', '0');
  raiz.setAttribute('role', 'group');
  raiz.setAttribute('aria-label', 'Pirámide de población: flechas izquierda y derecha para cambiar de grupo de edad');
  raiz.addEventListener('mouseover', (e) => pirApuntar(ctx, e));
  raiz.addEventListener('click', (e) => pirApuntar(ctx, e));
  raiz.addEventListener('mouseleave', () => pirLimpiar(ctx));
  raiz.addEventListener('keydown', (e) => pirTecla(ctx, e));
  raiz.addEventListener('focus', () => pirFoco(ctx));
  raiz.addEventListener('blur', () => pirLimpiar(ctx));
  doc.addEventListener('click', (e) => pirFuera(ctx, e));
}

/** Espera a que la pirámide esté montada (con sus datos) y la activa. */
export function pirInteractuar(doc: PirDocI, win: PirWinI, estilo: string): void {
  const listo = (): boolean => {
    const raiz = doc.querySelector('[data-testid="piramide"]');
    if (raiz === null || doc.pirDatos === undefined) return false;
    pirActivar(doc, raiz, doc.pirDatos, estilo);
    return true;
  };
  if (listo()) return;
  const obs = new win.MutationObserver(() => {
    if (listo()) obs.disconnect();
  });
  obs.observe(doc.body, { childList: true, subtree: true });
}

/** Funciones de la interacción, en orden. */
export const PIRAMIDE_INTERACT_FUNCTIONS = [pirValor, pirValoresHtml, pirItems, pirColocar, pirLimpiar, pirSeleccionar, pirIndice, pirApuntar, pirTecla, pirFoco, pirFuera, pirActivar, pirInteractuar];
