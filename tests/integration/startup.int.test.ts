import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { start, WARMUP_CRUCE_INTENTOS } from '../../src/server.js';
import { PARO_WARM_ATTEMPTS } from '../../src/ipc-route.js';
import { conEpa, fakeMcp, isEpaCall } from '../fake.js';

/** ¿Es una llamada de la renta y el paro de «cruce»? Su paso 1 busca, entre otras, la ECV. */
const isCruceCall = (a: Record<string, unknown>): boolean => (a.queries as string[] | undefined)?.includes('ECV') === true;

// Arranque real por HTTP contra un MCP que tarda en estar disponible: quien espera a /health debe encontrar
// el gráfico en su primera visita a la portada (REQ-CHART-6).
const servers: http.Server[] = [];
afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
  vi.restoreAllMocks();
});

const portOf = (s: http.Server): number => (s.address() as AddressInfo).port;
const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** MCP por HTTP con el protocolo grabado; responde 503 mientras `state.cold` es true. */
async function coldMcpServer() {
  const fake = fakeMcp();
  const state = { cold: true, refused: 0 };
  const ine = conEpa(fake.fetcher);
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString('utf8')));
    req.on('end', () => {
      if (state.cold) {
        state.refused++;
        res.writeHead(503).end();
        return;
      }
      void ine('mcp', { method: 'POST', headers: req.headers as Record<string, string>, body }).then(async (answer) => {
        res.writeHead(answer.status, Object.fromEntries(answer.headers));
        res.end(await answer.text());
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  return { fake, state, url: `http://127.0.0.1:${portOf(server)}/mcp` };
}

async function waitForHealth(base: string): Promise<number> {
  for (let polls = 1; polls <= 500; polls++) {
    if ((await fetch(`${base}/health`)).status === 200) return polls;
    await wait(10);
  }
  throw new Error('la app no llegó a estar sana');
}

describe('first visit after the app reports healthy', () => {
  it('shows the chart with both series even if the MCP was not ready when the app started', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const mcp = await coldMcpServer();
    const app = start({ INE_MCP_URL: mcp.url, PORT: '0' }, 20);
    servers.push(app);
    const base = `http://127.0.0.1:${portOf(app)}`;

    const starting = await fetch(`${base}/health`);
    expect(starting.status).toBe(503);
    expect(await starting.text()).toBe('starting');
    while (mcp.state.refused < 2) await wait(5);
    expect((await fetch(`${base}/health`)).status).toBe(503);

    mcp.state.cold = false;
    await waitForHealth(base);
    const warm = mcp.fake.methods.length;
    const first = await (await fetch(`${base}/`)).text();
    expect(first).toContain('<svg');
    expect(first.match(/<polyline /g)).toHaveLength(2);
    expect(first).toContain('data-testid="marcador-ipc"');
    expect(first).toContain('data-testid="marcador-salarios"');
    expect(first).toContain('<caption>IPC y salarios por año');
    expect(first).not.toContain('Datos no disponibles');
    expect(await (await fetch(`${base}/`)).text()).toBe(first);
    // La portada, la tasa de paro y la renta y el paro se calientan antes de /health: las visitas no piden nada más al MCP.
    expect(mcp.fake.methods).toHaveLength(warm);
    // Una sesión para la portada y una por intento de la tasa de paro y de la renta y el paro (este doble no los tiene).
    expect(mcp.fake.methods.filter((m) => m === 'initialize')).toHaveLength(1 + PARO_WARM_ATTEMPTS + WARMUP_CRUCE_INTENTOS);
    expect(mcp.fake.args.filter((a) => !isEpaCall(a))).toHaveLength(5);
  });

});

describe('health when the MCP is ready from the start', () => {
  it('is healthy at once when the MCP answers from the start', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = await coldMcpServer();
    mcp.state.cold = false;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = start({ INE_MCP_URL: mcp.url, PORT: '0' }, 1);
    servers.push(app);
    const base = `http://127.0.0.1:${portOf(app)}`;
    await waitForHealth(base);
    const warm = mcp.fake.methods.filter((m) => m === 'tools/call').length;
    expect(await (await fetch(`${base}/`)).text()).toContain('<svg');
    expect(mcp.fake.methods.filter((m) => m === 'tools/call')).toHaveLength(warm);
    // Los 5 pasos de la portada y, por intento de la tasa de paro y de la renta y el paro, el primero (este doble no los tiene).
    expect(mcp.fake.args.filter((a) => !isEpaCall(a))).toHaveLength(5);
    expect(mcp.fake.args.filter((a) => isEpaCall(a) && !isCruceCall(a))).toHaveLength(PARO_WARM_ATTEMPTS);
    expect(mcp.fake.args.filter(isCruceCall)).toHaveLength(WARMUP_CRUCE_INTENTOS);
    expect(warm).toBe(5 + PARO_WARM_ATTEMPTS + WARMUP_CRUCE_INTENTOS);
  });
});
