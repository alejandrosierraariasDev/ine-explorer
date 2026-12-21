import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMPARAR_FIELDS, COMPARAR_PATH } from '../../src/comparar.js';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { contractErrors } from '../../src/serie.js';
import { ipcMcp } from '../ipc-mcp.js';

let app: Server;
let base: string;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  app = createApp({ url: 'u', fetcher: ipcMcp().fetcher }, undefined, undefined, createDataCache(0)).listen(0);
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

describe('comparar territorios servido por la app', () => {
  it('cumple el contrato y admite ?territorios=', async () => {
    for (const q of ['', '?territorios=espana']) {
      const res = await fetch(base + COMPARAR_PATH + q);
      const body = (await res.json()) as { territorios: Array<{ datos: unknown[] }> };
      expect(res.status).toBe(200);
      expect(contractErrors(body, COMPARAR_FIELDS)).toEqual([]);
      expect(body.territorios[0]?.datos.length).toBeGreaterThan(0);
    }
  });
  it('el documento del contrato se sirve con y sin extensión, y su ejemplo es lo que sirve la consulta', async () => {
    const served = (await (await fetch(base + COMPARAR_PATH)).json()) as unknown;
    for (const path of ['/contrato.html', '/contrato']) {
      const res = await fetch(base + path);
      const html = await res.text();
      expect(res.status).toBe(200);
      const json = /ejemplo-respuesta">([\s\S]*?)<\/code>/.exec(html)?.[1] ?? '';
      expect(JSON.parse(json.replace(/&quot;/g, '"'))).toEqual(served);
    }
  });
  it('la portada estática enlaza el documento una vez', () => {
    const home = readFileSync('index.html', 'utf8');
    expect(home.split('data-testid="enlace-contrato"')).toHaveLength(2);
    expect(home).toContain('<a href="contrato.html" data-testid="enlace-contrato">');
  });
  it('sin datos del INE responde 503', async () => {
    const down = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('caído')) }, undefined, undefined, createDataCache(0)).listen(0);
    const root = `http://127.0.0.1:${(down.address() as AddressInfo).port}`;
    expect((await fetch(root + COMPARAR_PATH)).status).toBe(503);
    down.close();
  });
});
