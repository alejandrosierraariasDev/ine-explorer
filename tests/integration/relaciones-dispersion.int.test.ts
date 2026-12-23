import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/server.js';
import { fakeMcp, fixtures } from '../fake.js';

// FACT-62: la app sirve la página «Relaciones» con su gráfico de dispersión y su script, y la consulta «cruce» con
// la que se dibuja (renta y paro, 19 territorios); el script, ejecutado sobre un DOM mínimo, dibuja un punto por territorio.
let app: Server;
let base: string;

beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(fixtures()).fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterAll(() => {
  app.close();
});

describe('Relaciones: dispersión de renta y paro', () => {
  it('la página lleva el contenedor del gráfico y carga su script', async () => {
    const html = await (await fetch(`${base}/relaciones.html`)).text();
    expect(html).toContain('data-testid="relaciones-grafico"');
    expect(html).toContain('<script src="relaciones-dispersion.js" defer></script>');
    const script = await fetch(`${base}/relaciones-dispersion.js`);
    expect(script.status).toBe(200);
    expect(script.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
  });
  it('«cruce» da renta y paro de los 19 territorios del último año común, y el script los dibuja', async () => {
    const script = await (await fetch(`${base}/relaciones-dispersion.js`)).text();
    const anio = new Date().getFullYear();
    const cuerpo = await Promise.any([anio, anio - 1, anio - 2].map(async (y) => {
      const r = await fetch(`${base}/cruce?indicador_a=renta-neta-media-persona&indicador_b=tasa-paro&periodo=${y}`);
      if (!r.ok) throw new Error('sin datos');
      return r.json() as Promise<{ total_territorios: number; territorios: unknown[] }>;
    }));
    expect(cuerpo.total_territorios).toBe(19);
    const caja = { innerHTML: '', textContent: '', clientWidth: 800 };
    const doc = { getElementById: (id: string) => (id === 'rel-dispersion' ? caja : null) };
    const win = { addEventListener: () => undefined };
    const pedidos: string[] = [];
    const fetchLocal = (u: string): Promise<Response> => (pedidos.push(u), fetch(`${base}/${u}`));
    new Function('document', 'window', 'fetch', script)(doc, win, fetchLocal);
    await vi.waitFor(() => expect(caja.innerHTML).not.toBe(''));
    expect(caja.innerHTML.match(/data-testid="relaciones-punto"/g)).toHaveLength(19);
    expect(pedidos.every((u) => u.startsWith('cruce?indicador_a=renta-neta-media-persona&indicador_b=tasa-paro&periodo='))).toBe(true);
  });
});
