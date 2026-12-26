import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mcpGrabado } from '../../src/grabado.js';
import { PORTADA_IPC_SCRIPT } from '../../src/ipc-portada-page.js';
import { createDataCache } from '../../src/ipc-route.js';
import { portadaPublicada } from '../../src/portada-estatica.js';
import { EXPLORE } from '../../src/fonts.js';
import { createApp } from '../../src/server.js';
import { ipcMcp } from '../ipc-mcp.js';

// FACT-55: la portada publicada (la de la app, generada con las respuestas grabadas del MCP) pide sus datos solo a la
// consulta «serie», que la app sirve con el doble del MCP del IPC; los datos que dibuja son los de esa respuesta.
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
  it('la portada no lleva URL de datos; el gráfico del IPC (explore.js → ipc-portada.js) solo pide «serie», que responde', async () => {
    const html = await portadaPublicada({ url: 'grabado:', fetcher: mcpGrabado() });
    expect([...html.matchAll(/\.json|ine\.es\/wstempus|https?:\/\/(?!www\.ine\.es\/)/g)]).toEqual([]);
    expect(html).toContain('<script src="explore.js" defer></script>');
    expect(EXPLORE).toContain("s.src = 'ipc-portada.js'");
    const urls = [...(PORTADA_IPC_SCRIPT.split('\n').at(-2) ?? '').matchAll(/"((?:data|https?:)[^"]*\.json)"/g)].map((m) => m[1]);
    expect(urls).toEqual(['data/serie/ipc-general/espana.json']);
    const res = await fetch(new URL(String(urls[0]), `${base}/`));
    expect(res.status).toBe(200);
    const serie = (await res.json()) as { datos: Array<{ periodo: string; valor: number }> };
    expect(serie.datos.length).toBeGreaterThan(0);
    expect(serie.datos.every((d) => /^\d{4}-\d{2}$/.test(d.periodo) && Number.isFinite(d.valor))).toBe(true);
  });

  it('la portada publicada lleva las marcas del diseño de FACT-30 y los enlaces a los documentos', async () => {
    const html = await portadaPublicada({ url: 'grabado:', fetcher: mcpGrabado() });
    for (const id of ['marca', 'seccion-grafico', 'chart-ipc', 'serie-ipc', 'serie-salarios', 'tabla-datos', 'fichas-fuentes', 'ficha-ipc', 'ficha-salarios', 'pie', 'serie-doc-enlace', 'enlace-contrato']) {
      expect(html).toContain(`data-testid="${id}"`);
    }
    expect(html).toContain('href="favicon.svg"');
    expect(html).not.toMatch(/(href|src)="\//);
  });
});
