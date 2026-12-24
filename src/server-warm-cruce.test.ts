import { afterEach, describe, expect, it, vi } from 'vitest';
import { rentaParoMcp } from '../tests/renta-paro-mcp.js';
import { createCruceCache } from './cruce-route.js';
import { warmCruce, WARMUP_CRUCE_INTENTOS, WARMUP_PAUSE_MS } from './server.js';

// FACT-62: la renta y el paro de «cruce» se calientan antes de que /health diga que la app está lista.
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const descargas = (mcp: ReturnType<typeof rentaParoMcp>): number => mcp.calls.filter((c) => c.tool === 'ine_select_multiple_table_data').length;

describe('warmCruce', () => {
  it('descarga una vez la renta y el paro y los deja en la caché: la siguiente lectura no vuelve al MCP', async () => {
    const mcp = rentaParoMcp();
    const cruce = createCruceCache();
    const giveUp = vi.fn(() => false);
    await warmCruce({ url: 'u', fetcher: mcp.fetcher }, cruce, giveUp, 1);
    expect(descargas(mcp)).toBe(1);
    expect(giveUp).toHaveBeenCalledTimes(1);
    expect(cruce.store.last?.fallo).toBe(false);
    expect(Object.keys(cruce.store.last?.source.indicadores ?? {}).sort((a, b) => a.localeCompare(b))).toEqual(['renta-neta-media-persona', 'tasa-paro']);
    const load = vi.fn();
    expect(await cruce.get(load)).toBe(cruce.store.last);
    expect(load).not.toHaveBeenCalled();
  });
  it('si falla, lo reintenta con la pausa dada hasta WARMUP_CRUCE_INTENTOS veces y luego se rinde sin datos', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp();
    mcp.fail(true);
    const cruce = createCruceCache();
    const giveUp = vi.fn(() => false);
    await warmCruce({ url: 'u', fetcher: mcp.fetcher }, cruce, giveUp, 1);
    expect(WARMUP_CRUCE_INTENTOS).toBe(3);
    expect(err).toHaveBeenCalledTimes(3);
    expect(err.mock.calls.map((c) => String(c[0]))).toEqual(['warm renta-paro', 'warm renta-paro', 'warm renta-paro']);
    expect(giveUp).toHaveBeenCalledTimes(3);
    expect(cruce.store.last).toBeUndefined();
  });
  it('vuelve a intentarlo tras un fallo y para en cuanto la descarga sale bien', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp();
    mcp.fail(true);
    const cruce = createCruceCache();
    const giveUp = vi.fn(() => {
      if (giveUp.mock.calls.length === 2) mcp.fail(false);
      return false;
    });
    await warmCruce({ url: 'u', fetcher: mcp.fetcher }, cruce, giveUp, 1);
    expect(giveUp).toHaveBeenCalledTimes(2);
    expect(descargas(mcp)).toBe(1);
    expect(cruce.store.last?.fallo).toBe(false);
  });
});

describe('warmCruce: cuándo para y cuánto espera', () => {
  it('no lo intenta si ya hay que rendirse, y para cuando giveUp lo dice', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp();
    await warmCruce({ url: 'u', fetcher: mcp.fetcher }, createCruceCache(), () => true, 1);
    expect(mcp.calls).toHaveLength(0);
    mcp.fail(true);
    let vueltas = 0;
    await warmCruce({ url: 'u', fetcher: mcp.fetcher }, createCruceCache(), () => vueltas++ >= 1, 1);
    expect(vueltas).toBe(2);
  });
  it('espera WARMUP_PAUSE_MS entre dos intentos por defecto, y se rinde por plazo de descarga', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mcp = rentaParoMcp();
    mcp.fail(true);
    const giveUp = vi.fn(() => false);
    const done = warmCruce({ url: 'u', fetcher: mcp.fetcher }, createCruceCache(), giveUp);
    await vi.advanceTimersByTimeAsync(WARMUP_PAUSE_MS - 1);
    expect(giveUp).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(giveUp).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(WARMUP_PAUSE_MS);
    await expect(done).resolves.toBeUndefined();
    expect(giveUp).toHaveBeenCalledTimes(3);
  });
  it('cada intento tiene el plazo de descarga dado', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const cuelga = (): Promise<Response> => new Promise(() => undefined);
    const done = warmCruce({ url: 'u', fetcher: cuelga }, createCruceCache(), () => false, 1, 50);
    await vi.advanceTimersByTimeAsync(49);
    expect(err).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(err).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    await expect(done).resolves.toBeUndefined();
    expect(err).toHaveBeenCalledTimes(3);
  });
});
