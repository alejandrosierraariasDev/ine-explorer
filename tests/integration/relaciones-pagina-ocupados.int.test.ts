import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server.js';
import { ESPERA_HOLGADA_MS, ocupadosSinPrisa } from '../esperas.js';
import { fakeIne } from '../fake.js';
import { runServed } from '../run-served.js';

// FACT-73: la página «Relaciones» (/relaciones.html, a la que lleva el enlace «Relaciones» de la cabecera) también
// lleva el bloque de ocupados por sector. Se pide la página a la app, se ejecuta el script SERVIDO de la sección sobre
// ese documento (jsdom) y el bloque entra en su hueco, sin crear otra sección ni volver a cargar la dispersión.

let app: Server | undefined;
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

/** Ejecuta en `dom` el script `src` que pide la página, con la app como origen de las rutas relativas. */
async function ejecutar(base: string, dom: JSDOM, src: string): Promise<void> {
  const win = { addEventListener: () => undefined, setTimeout: (f: () => void) => f() };
  const local = (u: string): Promise<Response> => fetch(`${base}/${u}`);
  await runServed(await (await fetch(`${base}/${src}`)).text(), dom.window.document, local, win);
}

describe('página «Relaciones» con los ocupados por sector', () => {
  it('pide el script de la sección y este pone el bloque con control, 4 áreas, leyenda y tabla en su hueco', async () => {
    const base = await start();
    const html = await (await fetch(`${base}/relaciones.html`)).text();
    const dom = new JSDOM(html);
    const d = dom.window.document;
    const scripts = [...d.querySelectorAll('script[src]')].map((s) => s.getAttribute('src'));
    expect(scripts).toContain('relaciones-areas.js');
    const appended: string[] = [];
    d.head.appendChild = <T extends Node>(n: T): T => {
      appended.push(String((n as unknown as Element).getAttribute('src')));
      return n;
    };
    await ejecutar(base, dom, 'relaciones-areas.js');
    await vi.waitFor(() => expect(d.querySelectorAll('[data-testid="grafico-ocupados-sector"] svg')).toHaveLength(1), { timeout: ESPERA_HOLGADA_MS + 5000 });
    const hueco = d.getElementById('relaciones-ocupados');
    expect(hueco?.querySelectorAll('[data-testid="relaciones-ocupados"]')).toHaveLength(1);
    expect(d.querySelectorAll('[data-testid="control-unidad"] [role="radio"]')).toHaveLength(2);
    expect(d.querySelector('[data-testid="unidad-opcion-miles"]')?.getAttribute('aria-checked')).toBe('true');
    expect(d.querySelectorAll('[data-testid^="area-"]')).toHaveLength(4);
    expect(d.querySelectorAll('[data-testid="leyenda-ocupados-sector"] button')).toHaveLength(4);
    expect(d.querySelectorAll('[data-testid="tabla-ocupados-sector"]')).toHaveLength(1);
    expect(d.querySelectorAll('#relaciones')).toHaveLength(0);
    expect(appended).toEqual([]);
  });
});
