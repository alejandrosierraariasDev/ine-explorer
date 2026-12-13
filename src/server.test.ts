import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPage, createApp, logCall, portOf, start } from './server.js';
import { fakeMcp, fixtures } from '../tests/fake.js';

const servers: Array<{ close: () => unknown }> = [];
afterEach(() => servers.splice(0).forEach((s) => s.close()));

async function get(path: string, method = 'GET') {
  const { fetcher, calls } = fakeMcp();
  const app = createApp({ url: 'u', fetcher }).listen(0);
  servers.push(app);
  const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`, { method });
  return { res, text: await res.text(), calls };
}

describe('server routes', () => {
  it('serves the page with five calls and no cache', async () => {
    const { res, text, calls } = await get('/?x=1');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(text).toContain('frente al IPC');
    expect(calls).toHaveLength(5);
  });
  it('serves health and 404', async () => {
    const h = await get('/health');
    expect(h.text).toBe('ok');
    expect(h.res.headers.get('content-type')).toBe('text/plain');
    expect(h.calls).toHaveLength(0);
    const n = await get('/nope');
    expect(n.res.status).toBe(404);
    expect(n.text).toBe('Not found');
    expect(n.res.headers.get('content-type')).toBe('text/plain');
    expect((await get('/', 'POST')).res.status).toBe(404);
  });
  it('starts from env', () => {
    expect(() => start({})).toThrow('INE_MCP_URL');
    const s = start({ INE_MCP_URL: 'https://x', PORT: '18431' });
    servers.push(s);
    expect((s.address() as AddressInfo).port).toBe(18431);
    expect(portOf({})).toBe(8080);
    expect(portOf({ PORT: '9' })).toBe(9);
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    logCall('ine_select_operation', 'ipc');
    expect(spy).toHaveBeenCalledWith('mcp ipc ine_select_operation');
    spy.mockRestore();
  });
});

describe('buildPage', () => {
  it('puts the two source blocks right after the chart figure', async () => {
    const { fetcher } = fakeMcp();
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.chart).toMatch(/<\/figure><section class="sources"/);
    expect(page.chart.match(/<article class="source"/g)).toHaveLength(2);
  });
  it('falls back on failure', async () => {
    const page = await buildPage({ url: 'u', fetcher: () => Promise.reject(new Error('x')) });
    expect(page).toEqual({ phrase: 'No se han podido obtener los datos del INE en este momento.', chart: '' });
  });
  it('falls back when the MCP answers without common years', async () => {
    const fx = fixtures();
    for (const d of fx[4].results[1]?.results[0]?.Data ?? []) d.Anyo = 1999;
    const { fetcher } = fakeMcp(() => fx);
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.chart).toBe('');
    expect(page.phrase).toContain('No se han podido');
  });
});
