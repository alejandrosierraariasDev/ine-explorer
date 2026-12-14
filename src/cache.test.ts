import { describe, expect, it, vi } from 'vitest';
import { createCache, DEFAULT_TTL_MS } from './cache.js';

describe('cache', () => {
  it('reuses a value within the ttl and reloads after it', async () => {
    let t = 0;
    const c = createCache<number>(1000, () => t);
    const load = vi.fn(() => Promise.resolve({ value: load.mock.calls.length, cacheable: true }));
    expect(await c.get(load)).toBe(1);
    t = 999;
    expect(await c.get(load)).toBe(1);
    t = 1000;
    expect(await c.get(load)).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('does not keep non-cacheable values', async () => {
    const c = createCache<number>();
    const load = vi.fn(() => Promise.resolve({ value: 1, cacheable: false }));
    await c.get(load);
    await c.get(load);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('shares one load between concurrent visits and recovers from errors', async () => {
    const c = createCache<number>();
    const load = vi.fn(() => Promise.resolve({ value: 7, cacheable: true }));
    expect(await Promise.all([c.get(load), c.get(load)])).toEqual([7, 7]);
    expect(load).toHaveBeenCalledTimes(1);
    const c2 = createCache<number>();
    await expect(c2.get(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(await c2.get(load)).toBe(7);
  });
  it('never reuses a value with ttl 0', async () => {
    const c = createCache<number>(0, () => 5);
    const load = vi.fn(() => Promise.resolve({ value: 1, cacheable: true }));
    await c.get(load);
    await c.get(load);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('defaults to one hour', () => expect(DEFAULT_TTL_MS).toBe(3_600_000));
});
