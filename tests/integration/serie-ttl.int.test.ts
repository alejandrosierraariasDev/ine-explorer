import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { start } from '../../src/server.js';
import { SERIE_PATH } from '../../src/serie.js';
import { ipcMcpServer } from '../ipc-mcp.js';

// FACT-55: la consulta «serie» (que alimenta el gráfico del IPC de la portada) vuelve a pedir la serie al MCP en
// cuanto caduca SERIE_CACHE_TTL_SECONDS; mientras está vigente, sirve lo guardado.
const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
  vi.restoreAllMocks();
});

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function boot(env: NodeJS.ProcessEnv) {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const mcp = await ipcMcpServer();
  const server = start({ INE_MCP_URL: mcp.url, PORT: '0', ...env }, 20);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  servers.push(mcp, server);
  const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  while ((await fetch(`${root}/health`)).status !== 200) await sleep(10);
  const periods = async (): Promise<string> => JSON.stringify(await (await fetch(root + SERIE_PATH)).json());
  return { periods, set: mcp.set };
}

describe('SERIE_CACHE_TTL_SECONDS', () => {
  it('al caducar, la consulta «serie» refleja la serie actual del MCP', async () => {
    const { periods, set } = await boot({ SERIE_CACHE_TTL_SECONDS: '0.3' });
    expect(await periods()).not.toContain('2026-10');
    set('octubre');
    expect(await periods()).not.toContain('2026-10');
    await sleep(350);
    expect(await periods()).toContain('2026-10');
  });
  it('sin la variable, la serie sigue la vigencia de la portada', async () => {
    const { periods, set } = await boot({ CACHE_TTL_SECONDS: '3600' });
    expect(await periods()).not.toContain('2026-10');
    set('octubre');
    await sleep(350);
    expect(await periods()).not.toContain('2026-10');
  });
});
