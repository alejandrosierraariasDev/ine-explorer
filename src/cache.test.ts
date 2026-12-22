import { describe, expect, it, vi } from 'vitest';
import { createCache, DEFAULT_TTL_MS, type Loaded } from './cache.js';

function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void } {
  const box: { resolve?: (v: T) => void } = {};
  const promise = new Promise<T>((r) => {
    box.resolve = r;
  });
  return { promise, resolve: (v: T) => box.resolve?.(v) };
}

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

describe('cache invalidate', () => {
  it('invalidate drops the stored value so the next visit loads again', async () => {
    const c = createCache<number>(1000, () => 0);
    const load = vi.fn(() => Promise.resolve({ value: load.mock.calls.length, cacheable: true }));
    expect(await c.get(load)).toBe(1);
    expect(await c.get(load)).toBe(1);
    c.invalidate();
    expect(await c.get(load)).toBe(2);
    expect(await c.get(load)).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('after invalidate, a load started before is not shared nor stored', async () => {
    const c = createCache<string>(1000, () => 0);
    const pending = deferred<Loaded<string>>();
    const old = c.get(() => pending.promise);
    c.invalidate();
    const fresh = vi.fn(() => Promise.resolve({ value: 'new', cacheable: true }));
    const next = c.get(fresh);
    pending.resolve({ value: 'old', cacheable: true });
    expect(await old).toBe('old');
    expect(await next).toBe('new');
    expect(await c.get(fresh)).toBe('new');
    expect(fresh).toHaveBeenCalledTimes(1);
  });
  it('a load started before invalidate does not clear the pending load started after it', async () => {
    const c = createCache<string>(1000, () => 0);
    const oldLoad = deferred<Loaded<string>>();
    const newLoad = deferred<Loaded<string>>();
    const old = c.get(() => oldLoad.promise);
    c.invalidate();
    const newer = vi.fn(() => newLoad.promise);
    const a = c.get(newer);
    oldLoad.resolve({ value: 'old', cacheable: true });
    expect(await old).toBe('old');
    const b = c.get(newer);
    newLoad.resolve({ value: 'new', cacheable: true });
    expect(await Promise.all([a, b])).toEqual(['new', 'new']);
    expect(newer).toHaveBeenCalledTimes(1);
  });
});
