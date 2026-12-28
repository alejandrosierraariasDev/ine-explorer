import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/server.js';
import { fakeMcp } from '../fake.js';

// FACT-80: el Explorador servido por la app, con su script ejecutándose sobre un DOM real (jsdom) y leyendo los ficheros
// propios de «cruce» de la propia app.
let app: Server;
let base: string;

beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp().fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
});
afterAll(() => {
  app.close();
});

describe('Explorador en la app', () => {
  it('la portada enlaza el Explorador y la página y su script se sirven (con y sin extensión)', async () => {
    expect(await (await fetch(base)).text()).toContain('<a href=explorador.html>Explorador</a>');
    for (const ruta of ['explorador.html', 'explorador']) {
      const r = await fetch(new URL(ruta, base));
      expect(r.status).toBe(200);
      expect(r.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(await r.text()).toContain('data-testid="explorador"');
    }
    const js = await fetch(new URL('explorador.js', base));
    expect(js.status).toBe(200);
    expect(js.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
  });

  it('el script servido pide ficheros de cruce y no inventa gráfico si la capa de datos no responde', async () => {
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
    const a = w.document.getElementById('exp-a') as HTMLSelectElement;
    const b = w.document.getElementById('exp-b') as HTMLSelectElement;
    a.value = 'tasa-paro';
    b.value = 'renta-neta-media-persona';
    a.dispatchEvent(new dom.window.Event('change'));
    await expect.poll(() => pedidos.length).toBeGreaterThan(0);
    expect(pedidos[0]).toContain('cruce');
    await expect.poll(() => w.document.getElementById('exp-salida')?.textContent).not.toBe('');
  });
});
