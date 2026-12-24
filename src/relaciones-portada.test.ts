import { describe, expect, it } from 'vitest';
import { enRelaciones, type DocRelaciones } from './relaciones-portada.js';

// FACT-63: una sola sección «Relaciones» en la portada, la cree el script que la cree.
const PIEZAS = { marco: '<section id="relaciones">[<!--a-->][<!--b-->]</section>', script: 'relaciones-dispersion.js' };

/** Documento mínimo: cada selector presente es un sitio que anota lo que recibe; los scripts añadidos, aparte. */
function documento(presentes: string[]): { doc: DocRelaciones; log: string[]; scripts: string[] } {
  const log: string[] = [];
  const scripts: string[] = [];
  const sitio = (sel: string) => ({ insertAdjacentHTML: (pos: string, html: string) => log.push(`${sel} ${pos} ${html}`) });
  const doc: DocRelaciones = {
    querySelector: (sel) => (presentes.includes(sel) ? sitio(sel) : null),
    createElement: () => ({ src: '' }),
    head: { appendChild: (n) => scripts.push(n.src) },
  };
  return { doc, log, scripts };
}

describe('enRelaciones', () => {
  it('sin sección ni IPC, la crea al final de <main> con el bloque en su hueco y carga la dispersión', () => {
    const { doc, log, scripts } = documento(['main']);
    expect(enRelaciones(doc, PIEZAS, 'b', 'B$&')).toBe(true);
    expect(log).toStrictEqual(['main beforeend <section id="relaciones">[<!--a-->][B$&]</section>']);
    expect(scripts).toStrictEqual(['relaciones-dispersion.js']);
  });
  it('sin sección y con la del IPC, la crea justo antes de ella', () => {
    const { doc, log, scripts } = documento(['main', '#ipc']);
    expect(enRelaciones(doc, PIEZAS, 'a', 'A')).toBe(true);
    expect(log).toStrictEqual(['#ipc beforebegin <section id="relaciones">[A][<!--b-->]</section>']);
    expect(scripts).toStrictEqual(['relaciones-dispersion.js']);
  });
  it('con la sección ya puesta, solo añade el bloque a su hueco y no vuelve a cargar la dispersión', () => {
    const { doc, log, scripts } = documento(['main', '#ipc', '#b']);
    expect(enRelaciones(doc, PIEZAS, 'b', 'B')).toBe(false);
    expect(log).toStrictEqual(['#b beforeend B']);
    expect(scripts).toStrictEqual([]);
  });
  it('sin <main> ni IPC no inserta nada (aunque pida la dispersión, que no encontrará su caja)', () => {
    const { doc, log, scripts } = documento([]);
    expect(enRelaciones(doc, PIEZAS, 'a', 'A')).toBe(true);
    expect(log).toStrictEqual([]);
    expect(scripts).toStrictEqual(['relaciones-dispersion.js']);
  });
});
