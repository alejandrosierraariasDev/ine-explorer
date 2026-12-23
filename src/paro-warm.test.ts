import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeEpaMcp, fakeMcp } from '../tests/fake.js';
import { createDataCache, PARO_WARM_ATTEMPTS, warmParo } from './ipc-route.js';
import type { Fetcher } from './mcp.js';

// Calentamiento de «comparar territorios» (tasa de paro) antes de dar la app por lista: la primera descarga de la EPA
// contra un MCP recién arrancado puede agotar el plazo; se repite hasta que queda en la caché.

afterEach(() => {
  vi.restoreAllMocks();
});

const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

/** Doble EPA que falla (como un MCP en frío) las `down` primeras descargas; `tries` cuenta las descargas empezadas. */
function coldEpa(down: number): { fetcher: Fetcher; state: { tries: number } } {
  const fake = fakeEpaMcp();
  const state = { tries: 0 };
  const fetcher: Fetcher = (url, init) => {
    if ((JSON.parse(init?.body as string) as { method: string }).method === 'initialize') state.tries++;
    return state.tries <= down ? Promise.reject(new Error('frío')) : fake.fetcher(url, init);
  };
  return { fetcher, state };
}

describe('warmParo: la tasa de paro queda en la caché antes de la primera visita', () => {
  it('a la primera: una sola descarga, y la siguiente visita sale de la caché', async () => {
    const fake = fakeEpaMcp();
    const cache = createDataCache();
    expect(await warmParo({ url: 'u', fetcher: fake.fetcher }, cache, () => false)).toBe(true);
    expect(fake.methods.filter((m) => m === 'initialize')).toHaveLength(1);
    expect(fake.calls).toHaveLength(5);
    expect(cache.store.last?.records).toHaveLength(19 * 16);
    await cache.get(() => Promise.reject(new Error('no debe volver al INE')));
  });
  it('si el MCP está en frío lo repite hasta tenerla, y entonces para', async () => {
    const err = quiet();
    const { fetcher, state } = coldEpa(2);
    const cache = createDataCache();
    expect(await warmParo({ url: 'u', fetcher }, cache, () => false)).toBe(true);
    expect(state.tries).toBe(3);
    expect(err).toHaveBeenCalledTimes(2);
    expect(err).toHaveBeenCalledWith('paro-ccaa', expect.any(Error));
    expect(cache.store.last).toBeDefined();
  });
  it('lo deja para la primera visita tras PARO_WARM_ATTEMPTS fallos, sin guardar nada', async () => {
    quiet();
    const { fetcher, state } = coldEpa(99);
    const cache = createDataCache();
    expect(await warmParo({ url: 'u', fetcher }, cache, () => false)).toBe(false);
    expect(PARO_WARM_ATTEMPTS).toBe(3);
    expect(state.tries).toBe(3);
    expect(cache.store.last).toBeUndefined();
    expect(await warmParo({ url: 'u', fetcher }, createDataCache(), () => false, 1000, 1)).toBe(false);
    expect(state.tries).toBe(4);
  });
  it('no lo intenta, o deja de intentarlo, cuando giveUp() lo dice', async () => {
    quiet();
    const { fetcher, state } = coldEpa(99);
    expect(await warmParo({ url: 'u', fetcher }, createDataCache(), () => true)).toBe(false);
    expect(state.tries).toBe(0);
    expect(await warmParo({ url: 'u', fetcher }, createDataCache(), () => state.tries >= 1)).toBe(false);
    expect(state.tries).toBe(1);
  });
});

describe('warmParo: plazo y datos', () => {
  it('cada intento respeta el plazo de la descarga', async () => {
    quiet();
    const slow: Fetcher = () => new Promise(() => undefined);
    expect(await warmParo({ url: 'u', fetcher: slow }, createDataCache(), () => false, 20, 2)).toBe(false);
  });
  it('con un MCP sin la EPA no guarda datos inventados', async () => {
    quiet();
    const fake = fakeMcp();
    const cache = createDataCache();
    expect(await warmParo({ url: 'u', fetcher: fake.fetcher }, cache, () => false)).toBe(false);
    expect(fake.methods.filter((m) => m === 'initialize')).toHaveLength(PARO_WARM_ATTEMPTS);
    expect(cache.store.last).toBeUndefined();
  });
});
