import { describe, expect, it, vi } from 'vitest';
import { loadPage, buildPage, createPageCache, DEADLINE_MS, renderSavedNotice, warmUp } from './server.js';
import { fakeMcp } from '../tests/fake.js';

const loadForTest = (o: Parameters<typeof loadPage>[0], c: { store: Parameters<typeof loadPage>[2] }) =>
  loadPage(o, new Date(), c.store);
const down = vi.fn(() => Promise.reject(new Error('down')));

describe('fallback to last good data', () => {
  it('formats the saved date and time', () => {
    const html = renderSavedNotice(new Date(2026, 11, 10, 9, 5));
    expect(html).toContain('Se muestran los últimos datos guardados: datos del 2026-12-10 (09:05).');
  });
  it('shows the unavailable notice when nothing was saved', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const page = await buildPage({ url: 'u', fetcher: down });
    expect(page).toEqual({ phrase: 'Datos no disponibles: el INE no responde en este momento.', chart: '', notice: '' });
    err.mockRestore();
  });
  it('serves the last good page with its date after a failure, and clears it on recovery', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let t = 0;
    const cache = createPageCache(1000, () => t);
    const good = fakeMcp().fetcher;
    let up = true;
    const fetcher: typeof fetch = (...a) => (up ? good(...a) : down());
    const opts = { url: 'u', fetcher };
    await warmUp(opts, cache);
    const saved = cache.store.good;
    expect(saved?.page.chart).not.toBe('');
    up = false;
    t = 5000;
    const shown = await cache.get(() => loadForTest(opts, cache));
    expect(shown.notice).toMatch(/datos del \d{4}-\d{2}-\d{2}/);
    expect(shown.chart).toBe(saved?.page.chart);
    expect(cache.store.good).toBe(saved);
    up = true;
    t = 5500;
    const back = await cache.get(() => loadForTest({ url: 'u', fetcher: fakeMcp().fetcher }, cache));
    expect(back.notice).toBe('');
    err.mockRestore();
  });
});

describe('MCP deadline and saved page', () => {
  it('treats a slow MCP as down', async () => {
    vi.useFakeTimers();
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const never = vi.fn(() => new Promise<Response>(() => undefined));
      const p = buildPage({ url: 'u', fetcher: never });
      await vi.advanceTimersByTimeAsync(DEADLINE_MS);
      expect((await p).phrase).toContain('Datos no disponibles');
      expect(err).toHaveBeenCalledWith('buildPage', expect.objectContaining({ message: 'El MCP no responde a tiempo' }));
    } finally {
      err.mockRestore();
      vi.useRealTimers();
    }
  });
  it('serves the saved page as non-cacheable with its date when the MCP fails', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const page = { phrase: 'p', chart: 'c', notice: '' };
      const r = await loadPage({ url: 'u', fetcher: down }, new Date(), { good: { page, at: new Date(2026, 11, 10, 9, 0) } });
      expect(r.cacheable).toBe(false);
      expect(r.value.chart).toBe('c');
      expect(r.value.phrase).toBe('p');
      expect(r.value.notice).toContain('datos del 2026-12-10 (09:00)');
    } finally {
      err.mockRestore();
    }
  });
  it('leaves no pending deadline timer after a successful load', async () => {
    vi.useFakeTimers();
    try {
      const page = await buildPage({ url: 'u', fetcher: fakeMcp().fetcher });
      expect(page.chart).not.toBe('');
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

