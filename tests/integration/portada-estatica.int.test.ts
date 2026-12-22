import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDataCache } from '../../src/ipc-route.js';
import { createApp } from '../../src/server.js';
import { portadaEstatica, PORTADA_SERIE_SCRIPT } from '../../src/portada-estatica.js';
import { ipcMcp } from '../ipc-mcp.js';

// FACT-55: la portada publicada (index.html + gráfico del IPC) pide sus datos solo a la consulta «serie», que la app
// sirve con el doble del MCP del IPC; los datos que dibuja son los de esa respuesta.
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

describe('portada publicada y consulta «serie»', () => {
  it('la única URL de datos de la portada y del arranque de su script es la de «serie», y responde con periodos y valores', async () => {
    const html = portadaEstatica(readFileSync(new URL('../../index.html', import.meta.url), 'utf8'));
    const boot = PORTADA_SERIE_SCRIPT.split('\n').at(-2) ?? '';
    const urls = [...`${html}${boot}`.matchAll(/["(]((?:data|https?:)[^"')]*\.json)/g)].map((m) => m[1]);
    expect(urls).toEqual(['data/serie/ipc-general/espana.json']);
    const res = await fetch(new URL(String(urls[0]), `${base}/`));
    expect(res.status).toBe(200);
    const serie = (await res.json()) as { datos: Array<{ periodo: string; valor: number }> };
    expect(serie.datos.length).toBeGreaterThan(0);
    expect(serie.datos.every((d) => /^\d{4}-\d{2}$/.test(d.periodo) && Number.isFinite(d.valor))).toBe(true);
  });
});
