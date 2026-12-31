/// <reference lib="dom" />
/**
 * Filtros de la vista de dispersión renta-paro de «Relaciones» en la dirección de la página (FACT-88): el territorio y
 * el periodo (año) elegidos viajan en la query (`?territorio=Madrid&periodo=2022`), con el mismo mecanismo que la vista
 * del IPC (src/ipc-filtros-page.ts). Es una query y no una ruta: cualquier alojamiento estático sirve la página también
 * al recargar o al abrirla directamente.
 *
 * Es un script propio (/relaciones-filtros.js) que espera a que la dispersión tenga sus puntos y su selector de año
 * (los pone /relaciones-dispersion.js), añade el selector de territorio, agrupa los filtros y aplica la dirección. Las
 * funciones se publican con toString: no usan nada de fuera de ellas (salvo las de la lista de publicación).
 */
import { consulta, guardar, valido } from './ipc-filtros-page.js';
import { cargaIdioma } from './i18n.js';
import { scriptOf } from './relaciones-view.js';

/** Ruta del script (relativa a la página). */
export const DISPERSION_FILTROS_PATH = '/relaciones-filtros.js';

/** Territorios de los puntos dibujados, sin repetir y en su orden. */
export function territoriosDe(doc: Document): string[] {
  const nombres = Array.from(doc.querySelectorAll('[data-testid="scatter-point"]'), (p) => p.getAttribute('data-territorio') as string);
  return Array.from(new Set(nombres));
}

/**
 * Envuelve la dispersión en su contenedor de vista y le pone delante el grupo de filtros con el selector de territorio y el
 * de año que ya tiene. Devuelve el selector de territorio, o null si la página no trae la dispersión con su selector de año.
 */
export function prepararVista(doc: Document): HTMLSelectElement | null {
  const bloque = doc.querySelector('[data-testid="vista-principal"]');
  const control = doc.getElementById('rel-dispersion-control');
  const anio = doc.getElementById('rel-dispersion-anio');
  if (bloque === null || control === null || anio === null || bloque.parentNode === null) return null;
  const vista = doc.createElement('div');
  vista.setAttribute('data-testid', 'scatter-view');
  vista.style.display = 'contents';
  bloque.parentNode.insertBefore(vista, bloque);
  const grupo = doc.createElement('div');
  grupo.setAttribute('data-testid', 'filtros-dispersion');
  grupo.setAttribute('role', 'group');
  grupo.setAttribute('aria-label', 'Filtros de la dispersión');
  grupo.style.cssText = 'display:flex;flex-wrap:wrap;gap:var(--space-4)';
  grupo.insertAdjacentHTML('beforeend', '<label class="rel-disp-anio" for="rel-dispersion-territorio" data-testid="filtro-cambio-dispersion">Territorio <select id="rel-dispersion-territorio" data-testid="filtro-territorio"><option value="">Todos</option></select></label>');
  grupo.appendChild(control);
  anio.setAttribute('data-testid', 'filtro-periodo');
  vista.appendChild(grupo);
  vista.appendChild(bloque);
  return doc.getElementById('rel-dispersion-territorio') as HTMLSelectElement;
}

/** Marca como elegido el punto del territorio (el mismo gesto que un clic sobre él). */
export function elegirTerritorio(doc: Document, win: Window, nombre: string): void {
  const punto = Array.from(doc.querySelectorAll('[data-testid="scatter-point"]')).find((p) => p.getAttribute('data-territorio') === nombre);
  punto?.dispatchEvent(new (win as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent('click', { bubbles: true }));
}

/** Escribe en la dirección el territorio y el periodo actuales, sin recargar. */
export function guardarFiltros(win: Window, territorio: string, periodo: string): void {
  guardar(win, { territorio, periodo });
}

/**
 * Cuando la dispersión ya tiene puntos y años, rellena el territorio, aplica los valores de la dirección (los que no
 * existen se ignoran) y, cada vez que cambia un filtro, actualiza la dirección. Devuelve si lo hizo.
 */
export function montarFiltros(doc: Document, win: Window, selT: HTMLSelectElement): boolean {
  const selA = doc.getElementById('rel-dispersion-anio') as HTMLSelectElement;
  const territorios = territoriosDe(doc);
  if (territorios.length === 0 || selA.options.length === 0) return false;
  selT.insertAdjacentHTML('beforeend', territorios.map((t) => `<option value="${t}">${t}</option>`).join(''));
  const url = new URLSearchParams(win.location.search);
  const Evento = (win as unknown as { Event: typeof Event }).Event;
  const territorio = valido(url.get('territorio'), territorios);
  const anio = valido(url.get('periodo'), Array.from(selA.options, (o) => o.value));
  const guardarActual = (): void => guardarFiltros(win, selT.value, selA.value);
  selT.addEventListener('change', () => {
    elegirTerritorio(doc, win, selT.value);
    guardarActual();
  });
  selA.addEventListener('change', guardarActual);
  selT.value = territorio;
  elegirTerritorio(doc, win, territorio);
  if (anio !== '' && anio !== selA.value) {
    selA.value = anio;
    selA.dispatchEvent(new Evento('change'));
  }
  return true;
}

/** Monta los filtros ya o, en cuanto la dispersión tenga lo que necesita. */
export function iniciarDispersionFiltros(doc: Document, win: Window): void {
  const selT = prepararVista(doc);
  if (selT === null || montarFiltros(doc, win, selT)) return;
  const observador = new (win as unknown as { MutationObserver: typeof MutationObserver }).MutationObserver(() => {
    if (montarFiltros(doc, win, selT)) observador.disconnect();
  });
  observador.observe(doc, { childList: true, subtree: true });
}

export const DISPERSION_FILTROS_FUNCTIONS = [consulta, valido, guardar, territoriosDe, prepararVista, elegirTerritorio, guardarFiltros, montarFiltros, iniciarDispersionFiltros];

/** Marca de la página «Relaciones»: solo en ella carga este script el selector de idioma (la vista propia de la dispersión no lo lleva). */
export const RELACIONES_MARCA = '[data-testid="section-relaciones"]';

export const DISPERSION_FILTROS_SCRIPT = scriptOf(DISPERSION_FILTROS_FUNCTIONS, `iniciarDispersionFiltros(document,window);${cargaIdioma(RELACIONES_MARCA)}`);
