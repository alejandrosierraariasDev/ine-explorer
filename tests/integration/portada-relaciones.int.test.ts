import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOcupadosCache } from '../../src/ocupados-route.js';
import { createApp } from '../../src/server.js';
import { runServed } from '../run-served.js';
import { paroDe, rentaDe, rentaParoMcp } from '../renta-paro-mcp.js';

// FACT-62: la sección «Relaciones» de la portada lleva el gráfico de dispersión de renta y paro (consulta «cruce»),
// junto a los ocupados por sector de FACT-71. Se ejecutan los dos scripts servidos por la app sobre un DOM mínimo: el
// de la sección la monta y, ya en la página, carga el de la dispersión, que dibuja los 19 puntos en su caja. El doble
// del MCP solo sabe de renta y paro: los ocupados (sin dato de partida)
// fallan (tras sus reintentos), y aun así la dispersión se dibuja.

let app: Server | undefined;
afterEach(() => {
  app?.close();
});

async function start(): Promise<string> {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: rentaParoMcp().fetcher }, undefined, undefined, undefined, { deadlineMs: 2000, ocupados: createOcupadosCache() });
  await new Promise<void>((resolve) => app?.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

interface Nodo {
  innerHTML: string;
  textContent: string;
  clientWidth: number;
}

/** Portada mínima: <main> guarda lo que se le añade; los ids existen cuando su marcado está en <main>. */
function portada(base: string, pedidos: string[]): { main: { html: string }; nodo: (id: string) => Nodo | null; scripts: string[]; run: () => Promise<void> } {
  const main = {
    html: '',
    insertAdjacentHTML(_: string, h: string): void {
      main.html += h;
    },
  };
  const nodos = new Map<string, Nodo>();
  const nodo = (id: string): Nodo | null => {
    if (!main.html.includes(`id="${id}"`)) return null;
    if (!nodos.has(id)) nodos.set(id, { innerHTML: '', textContent: '', clientWidth: 720 });
    return nodos.get(id) ?? null;
  };
  const scripts: string[] = [];
  const cargados: Promise<void>[] = [];
  const win = { addEventListener: () => undefined };
  const fetchLocal = (u: string): Promise<Response> => (pedidos.push(u), fetch(`${base}/${u}`));
  const doc = {
    querySelector: (s: string) => (s === 'main' ? main : null),
    getElementById: nodo,
    createElement: () => ({ src: '' }),
    head: {
      insertAdjacentHTML: () => undefined,
      appendChild: (s: { src: string }) => {
        scripts.push(s.src);
        cargados.push(fetch(`${base}/${s.src}`).then(async (r) => runServed(await r.text(), doc, fetchLocal, win)));
      },
    },
  };
  const run = async (): Promise<void> => {
    await runServed(await (await fetch(`${base}/relaciones-areas.js`)).text(), doc, fetchLocal, win);
    await vi.waitFor(() => expect(cargados).toHaveLength(1));
    await Promise.all(cargados);
  };
  return { main, nodo, scripts, run };
}

describe('portada: sección «Relaciones» con la dispersión de renta y paro', () => {
  it('monta la sección y dibuja en ella los 19 puntos de «cruce», con los ejes rotulados', async () => {
    const pedidos: string[] = [];
    const p = portada(await start(), pedidos);
    await p.run();
    expect(p.main.html).toContain('data-testid="seccion-relaciones"');
    expect(p.main.html.match(/data-testid="relaciones-grafico"/g)).toHaveLength(1);
    expect(p.scripts).toEqual(['relaciones-dispersion.js']);
    await vi.waitFor(() => expect(p.nodo('rel-dispersion-aviso')?.textContent).toBe('19 territorios, año 2022'), { timeout: 3000 });
    const html = String(p.nodo('rel-dispersion')?.innerHTML);
    expect(html.match(/data-testid="scatter-point-/g)).toHaveLength(19);
    expect(html).toContain(`data-codigo="andalucia" data-renta="${rentaDe(0, 2022)}" data-paro="${paroDe(0, 2022)}"`);
    expect(html).toContain('data-testid="relaciones-eje-x" ');
    expect(html).toContain('>Renta neta media por persona (€)</tspan></text>');
    expect(html).toContain('>Tasa de paro (%)</tspan></text>');
    expect(html).toContain('data-periodo="2022"');
    expect(p.nodo('rel-dispersion-aviso')?.textContent).toBe('19 territorios, año 2022');
    // FACT-63: junto al gráfico, la frase (año y sentido de la correlación), la fuente con la ECV y la EPA y la tabla.
    expect(p.nodo('rel-conclusion')?.textContent).toBe('En 2022, la relación entre la renta y el paro de las comunidades autónomas es positiva: a más renta, más paro.');
    expect(p.main.html.match(/data-testid="relaciones-(conclusion|fuente|tabla)"/g)).toEqual(['data-testid="relaciones-conclusion"', 'data-testid="relaciones-fuente"', 'data-testid="relaciones-tabla"']);
    expect(p.main.html.match(/<a href="https:\/\/www\.ine\.es\/[^"]*">Encuesta de (Condiciones de Vida \(ECV\)|Población Activa \(EPA\))<\/a>/g)).toHaveLength(2);
    const tabla = String(p.nodo('rel-tabla-disp')?.innerHTML);
    expect(tabla.match(/<th scope="col">/g)).toHaveLength(3);
    expect(tabla.match(/<tr data-testid="relaciones-fila"/g)).toHaveLength(19);
    expect(tabla).toContain(`data-territorio="Andalucía" data-renta="${rentaDe(0, 2022)}" data-paro="${paroDe(0, 2022)}"`);
    expect(tabla).toContain('<caption>Renta y paro por territorio, 2022</caption>');
    // FACT-73: el bloque de los ocupados está desde el principio, con su aviso de carga; los ocupados (que este doble
    // del MCP no sirve) acaban con su aviso tras 3 intentos. La dispersión no los espera ni depende de ellos.
    expect(p.main.html).toContain('data-testid="relaciones-ocupados-cargando"');
    await vi.waitFor(() => expect(p.nodo('oc-cuerpo')?.innerHTML).toContain('data-testid="relaciones-aviso"'), { timeout: 3000 });
    const ocupados = 'data/ocupados-sector/espana.json';
    expect(pedidos[0]).toBe(ocupados);
    expect(pedidos.filter((u) => u === ocupados)).toHaveLength(3);
    expect(pedidos.filter((u) => u !== ocupados)).toEqual(['data/cruce/renta-neta-media-persona/tasa-paro.json']);
  });
});
