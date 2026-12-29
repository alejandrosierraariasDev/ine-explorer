/// <reference lib="dom" />
/**
 * Filtros de la vista del IPC en la dirección de la página (FACT-87): el territorio y el periodo (año) elegidos viajan
 * en la query (`?territorio=Madrid&periodo=2023`), de modo que copiar la dirección y abrirla en otra ventana deja la
 * vista igual. Es una query y no una ruta: cualquier alojamiento estático sirve la portada también al recargar.
 *
 * Como el resto de la portada, es un script propio (lo carga public/explore.js) que espera a que exista la sección del
 * IPC (/ipc-portada.js), le añade los dos selectores y mueve los de «Desde» y «Hasta» que ya tiene. Las funciones se
 * publican con toString: no usan nada de fuera de ellas.
 */
import { scriptOf } from './relaciones-view.js';

/** Ruta del script (la pide public/explore.js con la misma ruta, relativa a la portada). */
export const IPC_FILTROS_PATH = '/ipc-filtros.js';

/** Territorios que ofrece el filtro; el primero es el de los datos (total nacional) y el de la vista sin filtros. */
export const TERRITORIOS = ['España', 'Madrid', 'Cataluña', 'Andalucía', 'Comunitat Valenciana', 'País Vasco'];

/** Query resultante de aplicar `cambios` a `search`: un valor vacío quita el parámetro; sin parámetros, cadena vacía. */
export function consulta(search: string, cambios: Record<string, string>): string {
  const p = new URLSearchParams(search);
  for (const [k, v] of Object.entries(cambios)) {
    if (v === '') p.delete(k);
    else p.set(k, v);
  }
  const s = p.toString();
  return s === '' ? '' : `?${s}`;
}

/** Años (AAAA) de una lista de meses (AAAA-MM), sin repetir y en su orden. */
export function aniosDe(meses: string[]): string[] {
  return Array.from(new Set(meses.map((m) => m.slice(0, 4))));
}

/** El valor de la dirección si es uno de los válidos; si no, cadena vacía. */
export function valido(valor: string | null, validos: string[]): string {
  return validos.find((v) => v === valor) ?? '';
}

/** Identificadores de un campo: el del selector, su marca de prueba y, opcional, la marca de prueba de su etiqueta. */
export interface IdsCampo {
  id: string;
  testid: string;
  marca?: string;
}

/** Etiqueta y selector; cada opción es [valor, texto]. Con `marca`, la etiqueta lleva también esa marca de prueba. */
export function campo({ id, testid, marca = '' }: IdsCampo, etiqueta: string, opciones: string[][], elegido: string): string {
  const ops = opciones.map(([v, t]) => `<option value="${v}"${v === elegido ? ' selected' : ''}>${t}</option>`).join('');
  const deEtiqueta = marca === '' ? '' : ` data-testid="${marca}"`;
  return `<label for="${id}"${deEtiqueta}>${etiqueta}</label><select id="${id}" data-testid="${testid}">${ops}</select>`;
}

/**
 * Marcado de los filtros: territorio, periodo y el aviso de que solo hay datos del total nacional. Sin territorio
 * elegido (cadena vacía) el selector queda en su primera opción, el total nacional, y el aviso oculto.
 */
export function filtrosHtml(territorios: string[], anios: string[], territorio: string, anio: string): string {
  const terr = campo({ id: 'ipc-territorio', testid: 'filtro-territorio', marca: 'filtro-cambio-ipc' }, 'Territorio', territorios.map((t) => [t, t]), territorio);
  const per = campo({ id: 'ipc-periodo', testid: 'filtro-periodo' }, 'Periodo', [['', 'Todo'], ...anios.map((a) => [a, a])], anio);
  const aviso = `<p class="notice" id="ipc-filtro-aviso" data-testid="ipc-filtro-aviso"${territorio === '' ? ' hidden' : ''}>Solo hay datos del IPC del total nacional: se muestra España.</p>`;
  return `<div class="rel-zoom" role="group" aria-label="Filtros del IPC" data-testid="filtros-ipc">${terr}${per}</div>${aviso}`;
}

/** Pone en «Desde» y «Hasta» el primer y el último mes del año (todo el rango si es cadena vacía) y avisa del cambio. */
export function fijarTramo(win: Window, desde: HTMLSelectElement, hasta: HTMLSelectElement, anio: string): void {
  const meses = Array.from(desde.options, (o) => o.value).filter((m) => m.startsWith(anio));
  desde.value = meses[0] as string;
  hasta.value = meses[meses.length - 1] as string;
  desde.dispatchEvent(new (win as unknown as { Event: typeof Event }).Event('change'));
}

/** Escribe en la dirección los parámetros cambiados, sin recargar. */
export function guardar(win: Window, cambios: Record<string, string>): void {
  const { pathname, search, hash } = win.location;
  win.history.pushState(null, win.document.title, `${pathname}${consulta(search, cambios)}${hash}`);
}

/**
 * Envuelve el contenido de la sección del IPC en el contenedor de la vista. Es una caja propia (con tamaño medible)
 * que repite la retícula de la tarjeta (`.rel-card`: grid, mismo hueco), así que la maquetación no cambia.
 */
export function envolverVista(doc: Document): void {
  const seccion = doc.getElementById('ipc');
  if (seccion === null) return;
  const vista = doc.createElement('div');
  vista.setAttribute('data-testid', 'vista-principal');
  vista.style.display = 'grid';
  vista.style.gap = 'var(--space-4)';
  vista.style.minWidth = '0';
  while (seccion.firstChild !== null) vista.appendChild(seccion.firstChild);
  seccion.appendChild(vista);
}

/**
 * Añade los filtros a la sección del IPC cuando ya tiene sus meses. Devuelve si lo hizo. Lee de la dirección el
 * territorio y el periodo (los valores que no existen se ignoran) y, cada vez que cambian, actualiza la dirección.
 */
export function montarFiltros(doc: Document, win: Window, territorios: string[]): boolean {
  const desde = doc.getElementById('rel-desde') as HTMLSelectElement | null;
  const hasta = doc.getElementById('rel-hasta') as HTMLSelectElement | null;
  const grupo = doc.querySelector('.rel-zoom');
  if (desde === null || hasta === null || grupo === null || desde.options.length === 0) return false;
  envolverVista(doc);
  const anios = aniosDe(Array.from(desde.options, (o) => o.value));
  const url = new URLSearchParams(win.location.search);
  const territorio = valido(url.get('territorio'), territorios);
  const anio = valido(url.get('periodo'), anios);
  grupo.insertAdjacentHTML('beforebegin', filtrosHtml(territorios, anios, territorio, anio));
  const aviso = doc.getElementById('ipc-filtro-aviso') as HTMLElement;
  const selTerr = doc.getElementById('ipc-territorio') as HTMLSelectElement;
  const selAnio = doc.getElementById('ipc-periodo') as HTMLSelectElement;
  aviso.hidden = selTerr.value === territorios[0];
  selTerr.addEventListener('change', () => {
    aviso.hidden = selTerr.value === territorios[0];
    guardar(win, { territorio: selTerr.value === territorios[0] ? '' : selTerr.value });
  });
  selAnio.addEventListener('change', () => {
    fijarTramo(win, desde, hasta, selAnio.value);
    guardar(win, { periodo: selAnio.value });
  });
  doc.getElementById('rel-todo')?.addEventListener('click', () => {
    selAnio.selectedIndex = 0;
    guardar(win, { periodo: '' });
  });
  if (anio !== '') fijarTramo(win, desde, hasta, anio);
  return true;
}

/** Monta los filtros ya o, si la sección aún no está, en cuanto aparezca. */
export function iniciarFiltros(doc: Document, win: Window, territorios: string[]): void {
  if (montarFiltros(doc, win, territorios)) return;
  const observador = new (win as unknown as { MutationObserver: typeof MutationObserver }).MutationObserver(() => {
    if (montarFiltros(doc, win, territorios)) observador.disconnect();
  });
  observador.observe(doc, { childList: true, subtree: true });
}

export const IPC_FILTROS_FUNCTIONS = [consulta, aniosDe, valido, campo, filtrosHtml, fijarTramo, guardar, envolverVista, montarFiltros, iniciarFiltros];

export const IPC_FILTROS_SCRIPT = scriptOf(IPC_FILTROS_FUNCTIONS, `iniciarFiltros(document,window,${JSON.stringify(TERRITORIOS)});`);
