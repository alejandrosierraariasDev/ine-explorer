import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server.js';
import { ESPERA_HOLGADA_MS, ocupadosSinPrisa } from '../esperas.js';
import { fakeIne } from '../fake.js';
import { runServed } from '../run-served.js';

// FACT-73: los scripts SERVIDOS por la app, sobre un DOM de verdad (jsdom) y con los ocupados por sector que sí llegan.
// El bloque «Ocupados por sector» aparece enseguida (con su aviso de carga) y, al llegar los datos, trae el control de
// unidad, las 4 áreas, la leyenda, la frase, la fuente y la tabla; el control y la leyenda funcionan. Si la consulta no
// responde nunca, cada intento tiene su tiempo máximo y acaba el aviso de la capa de datos.

let app: Server | undefined;
let dom = new JSDOM();
afterEach(() => {
  app?.close();
  vi.restoreAllMocks();
});

async function start(): Promise<string> {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeIne() }, undefined, undefined, undefined, { deadlineMs: ESPERA_HOLGADA_MS, ocupados: ocupadosSinPrisa() });
  await new Promise<void>((resolve) => app?.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}

type Fetch = (u: string, init?: { signal?: AbortSignal }) => Promise<unknown>;

/** Portada con <main>: los scripts que la sección añade a la cabecera se piden a la app y se ejecutan servidos. */
function portada(base: string, fetchLocal: Fetch): { scripts: string[]; cargados: Promise<void>[]; run: (s: string) => Promise<void> } {
  dom = new JSDOM('<!doctype html><html><head></head><body><main></main></body></html>');
  const document = dom.window.document;
  const scripts: string[] = [];
  const cargados: Promise<void>[] = [];
  const win = { addEventListener: () => undefined, setTimeout: (f: () => void) => f() };
  const head = document.head;
  const append = head.appendChild.bind(head);
  head.appendChild = <T extends Node>(n: T): T => {
    const src = String((n as unknown as Element).getAttribute('src'));
    scripts.push(src);
    cargados.push(fetch(`${base}/${src}`).then(async (r) => runServed(await r.text(), document, fetchLocal, win)));
    return append(n);
  };
  const run = async (s: string): Promise<void> => runServed(await (await fetch(`${base}/${s}`)).text(), document, fetchLocal, win);
  return { scripts, cargados, run };
}

const q = (id: string): HTMLElement[] => [...dom.window.document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const texto = (id: string): string[] => q(id).map((e) => String(e.textContent));
const pulsar = (id: string): void => {
  q(id)[0]?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
};
const attr = (id: string, nombre: string): string | null | undefined => q(id)[0]?.getAttribute(nombre);
const num = (t: string): number => Number(t.replace(' %', '').replace(',', '.'));
const SECTORES = ['agricultura', 'industria', 'construccion', 'servicios'];

/** Suma, por fila de la tabla, de las celdas en % de los sectores dados. */
function sumasPorFila(sectores: string[]): number[] {
  return [...dom.window.document.querySelectorAll('[data-testid="ocupados-tabla"] tbody tr')].map((tr) => sectores.reduce((a, s) => a + num(String(tr.querySelector(`[data-testid="tabla-celda-${s}"]`)?.textContent)), 0));
}

/** Con los datos ya dibujados, sin tocar nada: un bloque con su título, el control en miles y todo lo de antes. */
function comprobarInicial(): void {
  const d = dom.window.document;
  expect(q('relaciones-ocupados')).toHaveLength(1);
  expect(d.querySelector('[data-testid="relaciones-ocupados"] h3')?.textContent).toBe('Ocupados por sector');
  expect(d.querySelectorAll('#relaciones')).toHaveLength(1);
  expect(q('relaciones-ocupados-cargando')).toHaveLength(0);
  expect(q('relaciones-aviso')).toHaveLength(0);
  expect(texto('control-unidad')[0]).toBe('miles de personas% del total');
  expect(attr('unidad-opcion-miles', 'aria-checked')).toBe('true');
  expect(attr('unidad-opcion-porcentaje', 'aria-checked')).toBe('false');
  expect(q('relaciones-area')).toHaveLength(4);
  expect(SECTORES.map((s) => q(`area-${s}`).length)).toEqual([1, 1, 1, 1]);
  expect(texto('relaciones-leyenda-entrada')).toEqual(['Agricultura', 'Industria', 'Construcción', 'Servicios']);
  expect(texto('conclusion-ocupados-sector')[0]).toMatch(/servicios concentran el \d+,\d %/);
  expect(texto('fuente-ocupados-sector')[0]).toContain('Encuesta de Población Activa (EPA)');
  expect(q('tabla-ocupados-sector')).toHaveLength(1);
  expect(q('grafico-ocupados-sector')).toHaveLength(1);
}

/** Con los datos ya dibujados: el control cambia la unidad (eje, tabla) y la leyenda oculta y restaura un sector. */
function comprobarInteraccion(): void {
  const ejeMiles = texto('eje-y-etiqueta');
  const tablaMiles = q('tabla-ocupados-sector')[0]?.innerHTML;
  expect(ejeMiles.some((t) => t.includes('%'))).toBe(false);

  pulsar('unidad-opcion-porcentaje');
  expect(attr('unidad-opcion-porcentaje', 'aria-checked')).toBe('true');
  expect(texto('eje-y-etiqueta').at(-1)).toBe('100 %');
  expect(texto('eje-y-etiqueta').every((t) => t.endsWith(' %'))).toBe(true);
  expect(texto('tabla-celda-industria').every((t) => t.endsWith(' %'))).toBe(true);
  for (const s of sumasPorFila(SECTORES)) expect(Math.abs(s - 100)).toBeLessThanOrEqual(0.1);

  pulsar('leyenda-entrada-industria');
  expect(attr('leyenda-entrada-industria', 'aria-pressed')).toBe('false');
  expect(q('area-industria')).toHaveLength(0);
  expect(q('relaciones-area')).toHaveLength(3);
  for (const s of sumasPorFila(['agricultura', 'construccion', 'servicios'])) expect(Math.abs(s - 100)).toBeLessThanOrEqual(0.1);
  pulsar('leyenda-entrada-industria');
  expect(attr('leyenda-entrada-industria', 'aria-pressed')).toBe('true');
  expect(q('area-industria')).toHaveLength(1);

  pulsar('unidad-opcion-miles');
  expect(texto('eje-y-etiqueta')).toEqual(ejeMiles);
  expect(q('tabla-ocupados-sector')[0]?.innerHTML).toBe(tablaMiles);
}

describe('portada: el bloque «Ocupados por sector» con datos, servido por la app', () => {
  for (const orden of [
    ['heatmap-portada.js', 'relaciones-areas.js'],
    ['relaciones-areas.js', 'heatmap-portada.js'],
  ]) {
    it(`con los scripts en orden ${orden.join(' → ')}: aparece enseguida, se rellena con los datos y el control y la leyenda funcionan`, async () => {
      const base = await start();
      const p = portada(base, (u) => fetch(`${base}/${u}`));
      for (const s of orden) {
        await p.run(s);
        if (s === 'relaciones-areas.js') expect(q('relaciones-ocupados-cargando')).toHaveLength(1);
      }
      await vi.waitFor(() => expect(q('control-unidad')).toHaveLength(1), { timeout: ESPERA_HOLGADA_MS + 5000 });
      await Promise.all(p.cargados);
      expect(p.scripts).toEqual(['relaciones-dispersion.js']);
      comprobarInicial();
      comprobarInteraccion();
    });
  }

  it('si la consulta no responde, cada intento se corta a los 20 s y, tras 3, queda el aviso de la capa de datos', async () => {
    const base = await start();
    const cortes: AbortController[] = [];
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const c = new AbortController();
      cortes.push(c);
      return c.signal;
    });
    // Los ocupados no responden nunca (hasta que se agota su plazo); lo demás (la dispersión) no está.
    const nunca: Fetch = (u, init) => (u.startsWith('data/ocupados') ? new Promise((_ok, ko) => init?.signal?.addEventListener('abort', () => ko(new Error('tiempo agotado')))) : Promise.resolve(new Response('', { status: 404 })));
    const p = portada(base, nunca);
    await p.run('relaciones-areas.js');
    expect(q('relaciones-ocupados-cargando')).toHaveLength(1);
    for (let i = 1; i <= 3; i++) {
      await vi.waitFor(() => expect(cortes).toHaveLength(i));
      expect(q('relaciones-aviso')).toHaveLength(0);
      cortes[i - 1]?.abort();
    }
    await vi.waitFor(() => expect(q('relaciones-aviso')).toHaveLength(1));
    expect(q('relaciones-ocupados-cargando')).toHaveLength(0);
    expect(q('control-unidad')).toHaveLength(0);
    expect(timeout.mock.calls).toEqual([[20_000], [20_000], [20_000]]);
    await Promise.all(p.cargados);
  });
});
