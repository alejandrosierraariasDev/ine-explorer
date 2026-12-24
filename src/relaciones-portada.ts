/**
 * Una sola sección «Relaciones» en la portada (FACT-63). La montan dos scripts que llegan en cualquier orden: el de la
 * cuadrícula de calor (/heatmap-portada.js) y el de los ocupados por sector (/relaciones-areas.js). El primero que
 * llega crea la sección con su marco común (título, gráfico de dispersión de renta y paro con su frase, su fuente y su
 * tabla, y un hueco para cada bloque) y carga el script de la dispersión; el segundo solo pone su bloque en su hueco.
 * Así nunca hay dos secciones con el mismo título ni el mismo id.
 *
 * La función va tal cual en los dos scripts (no usa nada de fuera): ver `scriptOf` en src/relaciones-view.ts.
 */

/** Donde se puede insertar HTML: al final de su contenido o justo antes de él. */
export interface Insercion {
  insertAdjacentHTML(position: 'beforeend' | 'beforebegin', html: string): void;
}

/** Lo que se usa del documento: buscar por selector, crear y añadir la etiqueta del script de la dispersión. */
export interface DocRelaciones {
  querySelector(selector: string): Insercion | null;
  createElement(tag: 'script'): { src: string };
  head: { appendChild(node: { src: string }): unknown };
}

/** El marco común de la sección (con `<!--{hueco}-->` en cada hueco) y el script de la dispersión (ruta relativa). */
export interface MarcoRelaciones {
  readonly marco: string;
  readonly script: string;
}

/**
 * Pone `bloque` en el hueco `hueco` (un id) de la sección «Relaciones». Si la sección aún no está, la crea con el
 * bloque ya en su hueco, justo antes de la sección del IPC (#ipc, que sigue siendo la última) o al final de <main>, y
 * carga el script de la dispersión, que dibuja en ella. Devuelve true si ha creado la sección.
 */
export function enRelaciones(doc: DocRelaciones, piezas: MarcoRelaciones, hueco: string, bloque: string): boolean {
  const sitio = doc.querySelector(`#${hueco}`);
  if (sitio !== null) {
    sitio.insertAdjacentHTML('beforeend', bloque);
    return false;
  }
  const html = piezas.marco.replace(`<!--${hueco}-->`, () => bloque);
  const ipc = doc.querySelector('#ipc');
  if (ipc === null) doc.querySelector('main')?.insertAdjacentHTML('beforeend', html);
  else ipc.insertAdjacentHTML('beforebegin', html);
  const s = doc.createElement('script');
  s.src = piezas.script;
  doc.head.appendChild(s);
  return true;
}
