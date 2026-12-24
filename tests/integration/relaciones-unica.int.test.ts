import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server.js';
import { runServed } from '../run-served.js';
import { rentaParoMcp } from '../renta-paro-mcp.js';

// FACT-63: la portada tiene UNA sola sección «Relaciones» (un solo id="relaciones" y un solo título), con el gráfico de
// dispersión de renta y paro, su frase, su fuente (ECV y EPA) y su tabla, y después la cuadrícula de calor y los
// ocupados. La montan dos scripts servidos por la app que llegan en cualquier orden: el primero crea la sección y carga
// la dispersión; el segundo solo pone su bloque en su hueco.

let app: Server | undefined;
afterEach(() => {
  app?.close();
});

async function start(): Promise<string> {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: rentaParoMcp().fetcher }, undefined, undefined, undefined, { deadlineMs: 2000 });
  await new Promise<void>((resolve) => app?.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

/** Un elemento del DOM mínimo: su HTML y su texto; puede recibir HTML dentro (al final) o justo antes. */
interface Nodo {
  id: string;
  innerHTML: string;
  textContent: string;
  clientWidth: number;
  insertAdjacentHTML(pos: string, html: string): void;
}

/**
 * Portada mínima: el documento es una cadena; <main> la amplía al final, cada hueco por su id (insertando antes de su
 * cierre) y los ids existen cuando su marcado está en el documento.
 */
function portada(base: string): { html: () => string; nodo: (id: string) => Nodo | null; run: (scripts: string[]) => Promise<void>; scripts: string[] } {
  let doc = '';
  const nodos = new Map<string, Nodo>();
  const hueco = (id: string): Nodo => ({
    id,
    innerHTML: '',
    textContent: '',
    clientWidth: 720,
    insertAdjacentHTML: (_: string, h: string) => {
      const cierre = `<!--${id}--></div>`;
      doc = doc.replace(cierre, () => `<!--${id}-->${h}</div>`);
    },
  });
  const nodo = (id: string): Nodo | null => {
    if (!doc.includes(`id="${id}"`)) return null;
    if (!nodos.has(id)) nodos.set(id, hueco(id));
    return nodos.get(id) ?? null;
  };
  const main = { insertAdjacentHTML: (_: string, h: string) => (doc += h) };
  const scripts: string[] = [];
  const cargados: Promise<void>[] = [];
  const win = { addEventListener: () => undefined, setTimeout: (f: () => void) => f() };
  const fetchLocal = (u: string): Promise<Response> => fetch(`${base}/${u}`);
  const document = {
    querySelector: (s: string) => (s === 'main' ? main : nodo(s.replace(/^#/, ''))),
    getElementById: nodo,
    createElement: () => ({ src: '' }),
    head: {
      insertAdjacentHTML: () => undefined,
      appendChild: (s: { src: string }) => {
        scripts.push(s.src);
        cargados.push(fetch(`${base}/${s.src}`).then(async (r) => runServed(await r.text(), document, fetchLocal, win)));
      },
    },
  };
  const run = async (orden: string[]): Promise<void> => {
    for (const s of orden) await runServed(await (await fetch(`${base}/${s}`)).text(), document, fetchLocal, win);
    await vi.waitFor(() => expect(doc).toContain('data-testid="relaciones-ocupados"'), { timeout: 4000 });
    await vi.waitFor(() => expect(doc).toContain('data-testid="heatmap-section"'), { timeout: 4000 });
    await vi.waitFor(() => expect(cargados).toHaveLength(1));
    await Promise.all(cargados);
  };
  return { html: () => doc, nodo, run, scripts };
}

const contar = (html: string, texto: string): number => html.split(texto).length - 1;

describe('portada: una sola sección «Relaciones»', () => {
  for (const orden of [
    ['heatmap-portada.js', 'relaciones-areas.js'],
    ['relaciones-areas.js', 'heatmap-portada.js'],
  ]) {
    it(`con los scripts en orden ${orden.join(' → ')}: una sección, la dispersión primero y la cuadrícula y los ocupados en sus huecos`, async () => {
      const p = portada(await start());
      await p.run(orden);
      const html = p.html();
      expect(contar(html, 'id="relaciones"')).toBe(1);
      expect(contar(html, '<h2 id="relaciones-titulo">Relaciones</h2>')).toBe(1);
      expect(contar(html, 'data-testid="seccion-relaciones"')).toBe(1);
      expect(p.scripts).toEqual(['relaciones-dispersion.js']);
      const posiciones = ['relaciones-conclusion', 'relaciones-grafico', 'relaciones-fuente', 'relaciones-tabla', 'heatmap-section', 'relaciones-ocupados'].map((h) => html.indexOf(`data-testid="${h}"`));
      expect(posiciones.every((i) => i > html.indexOf('data-testid="seccion-relaciones"'))).toBe(true);
      expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones);
      await vi.waitFor(() => expect(p.nodo('rel-conclusion')?.textContent).toMatch(/^En 2022, la relación entre la renta y el paro/), { timeout: 3000 });
      expect(String(p.nodo('rel-tabla-disp')?.innerHTML).match(/<tr data-testid="relaciones-fila"/g)).toHaveLength(19);
    });
  }
});
