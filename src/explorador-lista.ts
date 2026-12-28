/**
 * Listado visible de un selector del Explorador. El `<select>` nativo se queda (su valor, sus opciones y su etiqueta son
 * los de siempre), pero no abre la ventana del sistema: se abre un listado en la propia página que se maneja solo con
 * teclado (Enter, espacio, flechas, Inicio, Fin y Escape) o con el ratón, y que se ve en pantalla mientras está abierto.
 *
 * Cada función es autocontenida (solo usa otras funciones de esta lista y `escExp`): el script de la página las
 * publica tal cual, así que el código que se prueba aquí es el que ejecuta el navegador.
 */
import { escExp } from './explorador-view.js';

/** Una opción del listado: la del valor actual va con `aria-selected="true"` y la activa, con su clase. */
export function opcionLista(id: string, i: number, texto: string, elegida: boolean, activa: boolean): string {
  const clase = activa ? 'exp-op exp-op-activa' : 'exp-op';
  return `<li role="option" id="${id}-op-${i}" class="${clase}" data-indice="${i}" aria-selected="${String(elegida)}">${escExp(texto)}</li>`;
}

/** Abre (o repinta) el listado de `sel` con la opción `activa` resaltada. */
export function abrirLista(sel: HTMLSelectElement, lista: HTMLElement, activa: number): void {
  lista.innerHTML = Array.from(sel.options, (o, i) => opcionLista(sel.id, i, o.text, i === sel.selectedIndex, i === activa)).join('');
  lista.hidden = false;
  sel.setAttribute('aria-expanded', 'true');
  sel.setAttribute('aria-activedescendant', `${sel.id}-op-${activa}`);
  sel.dataset.activa = String(activa);
}

/** Cierra el listado de `sel` sin cambiar su valor. */
export function cerrarLista(sel: HTMLSelectElement, lista: HTMLElement): void {
  lista.hidden = true;
  lista.innerHTML = '';
  sel.setAttribute('aria-expanded', 'false');
  sel.removeAttribute('aria-activedescendant');
  delete sel.dataset.activa;
}

/** Cierra el listado y deja elegida la opción `i`; si cambia el valor, avisa con un evento `change`. */
export function elegirLista(sel: HTMLSelectElement, lista: HTMLElement, i: number): void {
  cerrarLista(sel, lista);
  if (i === sel.selectedIndex) return;
  sel.selectedIndex = i;
  const Ev = (sel.ownerDocument.defaultView as unknown as { Event: typeof Event }).Event;
  sel.dispatchEvent(new Ev('change', { bubbles: true }));
}

/** Opción activa tras pulsar `tecla` con el listado abierto (dentro de [0, total - 1]); undefined si la tecla no mueve. */
export function moverLista(tecla: string, activa: number, total: number): number | undefined {
  if (tecla === 'ArrowDown') return Math.min(activa + 1, total - 1);
  if (tecla === 'ArrowUp') return Math.max(activa - 1, 0);
  if (tecla === 'Home') return 0;
  return tecla === 'End' ? total - 1 : undefined;
}

/**
 * Opción con la que se abre el listado cerrado al pulsar `tecla`: la flecha sin Alt ya avanza (o retrocede) una; Enter,
 * espacio y Alt+flecha abren en la actual. Undefined si la tecla no abre el listado.
 */
export function aperturaLista(tecla: string, alt: boolean, actual: number, total: number): number | undefined {
  if (tecla === 'Enter' || tecla === ' ' || alt) return ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(tecla) ? actual : undefined;
  return moverLista(tecla, actual, total);
}

/** Tecla con el listado abierto: mueve la activa, elige con Enter o espacio, cierra con Escape o Tab. */
export function teclaAbierta(ev: KeyboardEvent, sel: HTMLSelectElement, lista: HTMLElement, activa: number): void {
  if (ev.key === 'Tab') return cerrarLista(sel, lista);
  const destino = moverLista(ev.key, activa, sel.options.length);
  if (destino !== undefined) abrirLista(sel, lista, destino);
  else if (ev.key === 'Enter' || ev.key === ' ') elegirLista(sel, lista, activa);
  else if (ev.key === 'Escape') cerrarLista(sel, lista);
  else return;
  ev.preventDefault();
}

/** Tecla sobre el selector: con el listado cerrado lo abre si es una tecla de apertura; abierto, lo maneja. */
export function teclaLista(ev: KeyboardEvent, sel: HTMLSelectElement, lista: HTMLElement): void {
  const activa = sel.dataset.activa;
  if (activa !== undefined) return teclaAbierta(ev, sel, lista, Number(activa));
  const inicio = aperturaLista(ev.key, ev.altKey, sel.selectedIndex, sel.options.length);
  if (inicio === undefined) return;
  ev.preventDefault();
  abrirLista(sel, lista, inicio);
}

/** Pulsación sobre el selector: abre el listado en la opción actual, o lo cierra si ya estaba abierto. */
export function pulsarLista(ev: Event, sel: HTMLSelectElement, lista: HTMLElement): void {
  ev.preventDefault();
  sel.focus();
  if (sel.dataset.activa === undefined) abrirLista(sel, lista, sel.selectedIndex);
  else cerrarLista(sel, lista);
}

/** Clic en el listado: elige la opción pulsada (fuera de una opción no hace nada). */
export function clicLista(ev: Event, sel: HTMLSelectElement, lista: HTMLElement): void {
  const op = (ev.target as Element).closest('[data-indice]');
  if (op !== null) elegirLista(sel, lista, Number(op.getAttribute('data-indice')));
}

/** Conecta el selector `id` con su listado (`id`-lista). Sin alguno de los dos, no hace nada. */
export function montarLista(doc: Document, id: string): void {
  const sel = doc.getElementById(id) as HTMLSelectElement | null;
  const lista = doc.getElementById(`${id}-lista`);
  if (sel === null || lista === null) return;
  sel.addEventListener('keydown', (ev) => teclaLista(ev, sel, lista));
  sel.addEventListener('mousedown', (ev) => pulsarLista(ev, sel, lista));
  sel.addEventListener('blur', () => cerrarLista(sel, lista));
  lista.addEventListener('mousedown', (ev) => ev.preventDefault());
  lista.addEventListener('click', (ev) => clicLista(ev, sel, lista));
}

/** Funciones del listado, en orden (van detrás de las del Explorador, que traen `escExp`). */
export const LISTA_FUNCTIONS = [opcionLista, abrirLista, cerrarLista, elegirLista, moverLista, aperturaLista, teclaAbierta, teclaLista, pulsarLista, clicLista, montarLista];
