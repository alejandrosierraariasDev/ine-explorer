import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Fetcher } from './mcp.js';
import { createOcupadosCache } from './ocupados-route.js';
import { OCUPADOS_PATH } from './ocupados.js';
import { start, warmOcupados, WARMUP_PAUSE_MS } from './server.js';
import { conEpa, fakeMcp, isEpaCall } from '../tests/fake.js';
import { epaFixtures } from '../tests/fake-epa.js';

// FACT-72: el arranque calienta también los ocupados por sector; si no, la primera visita tras arrancar se quedaba
// con el aviso de error en la sección «Relaciones».
const servers: Array<{ close: () => unknown }> = [];
afterEach(() => {
  servers.splice(0).forEach((s) => s.close());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** MCP de la EPA que falla mientras `state.down` es true. */
function coldEpa() {
  const fake = fakeMcp(() => epaFixtures());
  const state = { down: true, attempts: 0 };
  const fetcher: Fetcher = (url, init) => {
    if (!state.down) return fake.fetcher(url, init);
    state.attempts++;
    return Promise.reject(new Error('down'));
  };
  return { fake, state, fetcher };
}

const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

describe('warmOcupados', () => {
  it('reintenta tras un fallo y para en cuanto hay datos guardados', async () => {
    const err = quiet();
    const { fake, state, fetcher } = coldEpa();
    const cache = createOcupadosCache();
    const giveUp = vi.fn(() => {
      if (state.attempts === 2) state.down = false;
      return false;
    });
    await warmOcupados({ url: 'u', fetcher }, cache, giveUp, 1);
    expect(state.attempts).toBe(2);
    expect(err).toHaveBeenCalledTimes(2);
    expect(err).toHaveBeenCalledWith('ocupados-data', expect.any(Error));
    expect(fake.calls).toHaveLength(5);
    expect(cache.store.last?.data.datos).toHaveLength(11);
    expect(cache.store.last?.fallo).toBe(false);
    expect(giveUp).toHaveBeenCalledTimes(3);
  });
  it('no lo intenta si hay que rendirse desde el principio', async () => {
    const { state, fetcher } = coldEpa();
    await warmOcupados({ url: 'u', fetcher }, createOcupadosCache(), () => true, 1);
    expect(state.attempts).toBe(0);
  });
  it('se rinde cuando se le dice, sin datos guardados', async () => {
    quiet();
    const { state, fetcher } = coldEpa();
    const cache = createOcupadosCache();
    await warmOcupados({ url: 'u', fetcher }, cache, () => state.attempts >= 3, 1);
    expect(state.attempts).toBe(3);
    expect(cache.store.last).toBeUndefined();
  });
  it('corta cada intento en el plazo de descarga dado', async () => {
    quiet();
    let attempts = 0;
    const hanging: Fetcher = () => {
      attempts++;
      return new Promise<Response>(() => undefined);
    };
    await warmOcupados({ url: 'u', fetcher: hanging }, createOcupadosCache(), () => attempts >= 2, 1, 5);
    expect(attempts).toBe(2);
  });
});

describe('warmOcupados: pausa', () => {
  it('espera la pausa por defecto entre dos intentos', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    quiet();
    const { state, fetcher } = coldEpa();
    const done = warmOcupados({ url: 'u', fetcher }, createOcupadosCache(), () => state.attempts >= 2);
    await vi.advanceTimersByTimeAsync(WARMUP_PAUSE_MS - 1);
    expect(state.attempts).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(state.attempts).toBe(2);
    await vi.advanceTimersByTimeAsync(WARMUP_PAUSE_MS);
    await expect(done).resolves.toBeUndefined();
  });
});

const tick = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe('start: la salud espera a los ocupados', () => {
  it('con el IPC ya listo sigue en 503 hasta tener los ocupados, y la primera consulta los sirve sin descargar', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    quiet();
    const realFetch = globalThis.fetch;
    const ipc = fakeMcp();
    const epa = coldEpa();
    const ine = conEpa(ipc.fetcher, { ...epa.fake, fetcher: epa.fetcher });
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? ine(url, init) : realFetch(url, init)));
    const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0' }, 5);
    servers.push(s);
    const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    const status = async (): Promise<number> => (await realFetch(`${base}/health`)).status;
    for (let i = 0; i < 300 && epa.state.attempts < 2; i++) await tick(2);
    // Las llamadas de la portada, sin las del calentamiento de la tasa de paro (este doble no la tiene).
    expect(ipc.args.filter((a) => !isEpaCall(a))).toHaveLength(5);
    expect(await status()).toBe(503);
    epa.state.down = false;
    for (let i = 0; i < 300 && (await status()) !== 200; i++) await tick(2);
    expect(await status()).toBe(200);
    const sessions = epa.fake.methods.filter((m) => m === 'initialize').length;
    const res = await realFetch(base + OCUPADOS_PATH);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { datos: unknown[] }).datos).toHaveLength(11);
    expect(epa.fake.methods.filter((m) => m === 'initialize')).toHaveLength(sessions);
    expect(sessions).toBe(1);
  });
});
