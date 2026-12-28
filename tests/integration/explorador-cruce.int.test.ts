import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCruceCache, createCruceParCache } from '../../src/cruce-route.js';
import { createApp } from '../../src/server.js';
import { CCAA, paroDe, rentaDe, rentaParoMcp, VALORES } from '../renta-paro-mcp.js';

// FACT-83: el Explorador servido por la app, con su script sobre un DOM real (jsdom), decide entre gráfico y aviso con
// los ficheros de «cruce» del par elegido, que con renta o paro leen los datos actuales del INE (doble del MCP, caché a 0).
const AVISO = 'No hay suficientes datos en común para comparar estos indicadores';
const mcp = rentaParoMcp();
let app: Server;
let base: string;

beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: mcp.fetcher }, undefined, undefined, undefined, { deadlineMs: 2000, cruce: createCruceCache(0), crucePar: createCruceParCache(0) });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
});
afterAll(() => {
  app.close();
});

async function abrir(): Promise<{ elegir: (a: string, b: string) => Promise<void>; doc: Document; pedidos: string[] }> {
  const html = await (await fetch(new URL('explorador.html', base))).text();
  const script = await (await fetch(new URL('explorador.js', base))).text();
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: base });
  const w = dom.window as unknown as { fetch: unknown; eval(s: string): void; document: Document };
  const pedidos: string[] = [];
  w.fetch = (u: string) => {
    pedidos.push(u);
    return fetch(new URL(u, base));
  };
  w.eval(script);
  const doc = w.document;
  const elegir = async (a: string, b: string): Promise<void> => {
    (doc.getElementById('exp-a') as HTMLSelectElement).value = a;
    const sb = doc.getElementById('exp-b') as HTMLSelectElement;
    sb.value = b;
    sb.dispatchEvent(new dom.window.Event('change'));
    await expect.poll(() => doc.querySelector('[data-testid="explorador-cargando"]')).toBeNull();
  };
  return { elegir, doc, pedidos };
}
const cuenta = (doc: Document, testid: string): number => doc.querySelectorAll(`[data-testid="${testid}"]`).length;
const descargas = (): number => mcp.calls.filter((c) => c.tool === 'ine_select_multiple_table_data').length;

describe('Explorador en la app: el par elegido decide con sus datos actuales', () => {
  it('ipc frente a tasa de paro pide los datos al INE y, sin puntos en común, avisa sin gráfico ni r', async () => {
    const { elegir, doc, pedidos } = await abrir();
    await elegir('tasa-paro', 'renta-neta-media-persona');
    const antes = descargas();
    pedidos.length = 0;
    await elegir('ipc', 'tasa-paro');
    expect(pedidos).toEqual(['data/cruce/tasa-paro/ipc/periodos.json']);
    expect(descargas()).toBe(antes + 1);
    expect(doc.getElementById('exp-salida')?.textContent).toBe(AVISO);
    for (const t of ['grafico-propuesto', 'valor-r', 'frase-relacion']) expect(cuenta(doc, t)).toBe(0);
  });
  it('tasa de paro frente a renta: dispersión con un punto por territorio y r; volver a un par sin datos, el aviso', async () => {
    const { elegir, doc } = await abrir();
    await elegir('tasa-paro', 'renta-neta-media-persona');
    expect(cuenta(doc, 'grafico-propuesto')).toBe(1);
    expect(cuenta(doc, 'grafico-punto')).toBe(CCAA.length);
    expect(cuenta(doc, 'valor-r')).toBe(1);
    await elegir('ocupados-sector', 'poblacion');
    expect(doc.getElementById('exp-salida')?.textContent).toBe(AVISO);
    expect(cuenta(doc, 'grafico-propuesto')).toBe(0);
  });
  it('IPC frente a ocupados totales sigue dibujando las líneas en el tiempo', async () => {
    const { elegir, doc } = await abrir();
    await elegir('ipc', 'ocupados-total');
    expect(doc.querySelector('[data-testid="chart"]')?.getAttribute('data-chart-type')).toBe('lines');
    expect(cuenta(doc, 'valor-r')).toBe(1);
  });
});

/** Cifras de prueba con dato solo en los `n` primeros territorios (los demás, sin valor, como el INE): `n` puntos en común. */
const soloPrimeros = (n: number): typeof VALORES => ({ renta: (i, anyo) => (i < n ? rentaDe(i, anyo) : null), paro: VALORES.paro });

describe('Explorador en la app: datos parciales del INE (territorios sin valor)', () => {
  it('con 2 territorios con dato en 2 periodos, avisa sin gráfico ni r; al pasar a 3, gráfico con 3 puntos y r', async () => {
    mcp.set(soloPrimeros(2));
    const { elegir, doc } = await abrir();
    await elegir('tasa-paro', 'renta-neta-media-persona');
    expect(doc.getElementById('exp-salida')?.textContent).toBe(AVISO);
    for (const t of ['grafico-propuesto', 'valor-r', 'frase-relacion']) expect(cuenta(doc, t)).toBe(0);
    mcp.set(soloPrimeros(3));
    await elegir('renta-neta-media-persona', 'tasa-paro');
    expect(cuenta(doc, 'grafico-propuesto')).toBe(1);
    expect(cuenta(doc, 'grafico-punto')).toBe(3);
    expect(cuenta(doc, 'valor-r')).toBe(1);
    expect(doc.getElementById('exp-salida')?.textContent).not.toContain(AVISO);
    mcp.set(VALORES);
  });
  it('los ficheros del par responden 200 con los territorios que tienen dato', async () => {
    mcp.set(soloPrimeros(2));
    const anio = (await (await fetch(new URL('data/cruce/tasa-paro/renta-neta-media-persona/2022.json', base))).json()) as { territorios: Array<{ valor_a: number }> };
    expect(anio.territorios.map((t) => t.valor_a)).toEqual([paroDe(0, 2022), paroDe(1, 2022)].map((v) => Math.round(v * 100) / 100));
    mcp.set(VALORES);
  });
});
