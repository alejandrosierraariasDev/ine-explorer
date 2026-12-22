import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDataCache } from '../../src/ipc-route.js';
import { SERIE_PATH } from '../../src/serie.js';
import { createApp, createPageCache } from '../../src/server.js';
import { ipcMcp } from '../ipc-mcp.js';

// FACT-55: la portada y el gráfico del IPC que pide justo después enseñan los mismos datos. Cuando la portada se
// recarga con datos nuevos del INE, la consulta «serie» deja de servir lo que tenía guardado aunque su caché siga vigente.
let app: Server | undefined;
afterEach(() => {
  app?.close();
  vi.restoreAllMocks();
});

async function boot(pageTtlMs: number) {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const mcp = ipcMcp();
  app = createApp({ url: 'u', fetcher: mcp.fetcher }, createPageCache(pageTtlMs), undefined, createDataCache(3_600_000));
  await new Promise<void>((resolve) => app?.listen(0, '127.0.0.1', resolve));
  const root = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  const serie = async (): Promise<string> => JSON.stringify(await (await fetch(root + SERIE_PATH)).json());
  const portada = async (): Promise<void> => {
    expect((await fetch(`${root}/`)).status).toBe(200);
  };
  return { serie, portada, set: mcp.set };
}

describe('coherencia entre la portada y la consulta «serie»', () => {
  it('al recargarse la portada con datos nuevos, la «serie» los refleja aunque su caché siga vigente', async () => {
    const { serie, portada, set } = await boot(0);
    expect(await serie()).not.toContain('2026-10');
    set('octubre');
    expect(await serie()).not.toContain('2026-10');
    await portada();
    expect(await serie()).toContain('2026-10');
  });
  it('si la portada no se vuelve a cargar, la «serie» sigue sirviendo lo guardado mientras está vigente', async () => {
    const { serie, portada, set } = await boot(3_600_000);
    await portada();
    expect(await serie()).not.toContain('2026-10');
    set('octubre');
    await portada();
    expect(await serie()).not.toContain('2026-10');
  });
});
