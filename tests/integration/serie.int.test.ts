import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDataCache, DATA_PATH } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { contractErrors, SERIE_PATH } from '../../src/serie.js';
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

type Dato = { periodo: string; valor: number };

describe('serie servida por la app', () => {
  it('cumple el contrato y trae los mismos periodos y valores que el fichero del gráfico', async () => {
    const rows = (await (await fetch(base + DATA_PATH)).json()) as Dato[];
    const res = await fetch(base + SERIE_PATH);
    const serie = (await res.json()) as { datos: Dato[] };
    expect(res.status).toBe(200);
    expect(contractErrors(serie)).toEqual([]);
    expect(serie.datos).toEqual(rows.map((r) => ({ periodo: r.periodo, valor: r.valor })));
  });
  it('admite el rango en la URL', async () => {
    const rows = (await (await fetch(base + DATA_PATH)).json()) as Dato[];
    const to = rows[1]?.periodo ?? '';
    const serie = (await (await fetch(`${base}${SERIE_PATH}?hasta=${to}`)).json()) as { datos: Dato[]; hasta: string };
    expect(serie.hasta).toBe(to);
    expect(serie.datos).toHaveLength(2);
  });
  it('sirve el documento con su ejemplo, también sin extensión', async () => {
    for (const path of ['/serie.html', '/serie']) {
      const res = await fetch(base + path);
      const html = await res.text();
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
      expect(html).toContain('serie-doc-ejemplo-respuesta');
    }
  });
  it('si el INE falla y no hay datos previos responde 503', async () => {
    app.close();
    const down = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('caído')) }, undefined, undefined, createDataCache(0)).listen(0);
    const root = `http://127.0.0.1:${(down.address() as AddressInfo).port}`;
    expect((await fetch(root + SERIE_PATH)).status).toBe(503);
    down.close();
  });
});
