import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, logCall, portOf, start } from '../../src/server.js';
import { fakeMcp, type Data } from '../fake.js';

const servers: Array<{ close: () => unknown }> = [];
afterEach(() => servers.splice(0).forEach((s) => s.close()));

async function get(path: string, data: () => Data, method = 'GET') {
  const { fetcher, calls, seen } = fakeMcp(data);
  const app = createApp({ url: 'u', fetcher }).listen(0);
  servers.push(app);
  const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`, { method });
  return { res, text: await res.text(), calls, seen };
}

const base: Data = {
  ipc: [{ Anyo: 2020, Valor: '105,0' }, { Anyo: 2022, Valor: 112 }, { Anyo: 2023, Valor: 120 }],
  salarios: [{ Anyo: 2019, Valor: 1 }, { Anyo: 2020, Valor: 23000 }, { Anyo: 2022, Valor: 24000 }],
};

describe('server', () => {
  it('renders the phrase and logs five steps per series', async () => {
    const { res, text, calls } = await get('/?x=1', () => base);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(text).toContain('IPC frente a salarios');
    expect(text).toContain('perdido un 2,2 %');
    expect(text).not.toContain('2019');
    expect(text).not.toContain('2023');
    expect(calls).toHaveLength(12);
  });
  it('asks the MCP for each series with its own ids', async () => {
    const steps = ['ine_tablas', 'ine_grupos', 'ine_valores', 'ine_valores', 'ine_datos'];
    const { seen, calls } = await get('/', () => base);
    expect(calls[0]).toBe('ine_operaciones');
    expect(calls[6]).toBe('ine_operaciones');
    expect(seen).toEqual([...steps.map((t) => `ipc:${t}`), ...steps.map((t) => `salarios:${t}`)]);
  });
  it.each([
    [{ ipc: [{ Anyo: 2020, Valor: 105 }, { Anyo: 2021, Valor: 108 }], salarios: [{ Anyo: 2020, Valor: 23000 }, { Anyo: 2021, Valor: 23500 }] }, 'Entre 2020 y 2021, los salarios han perdido un 0,7 %'],
    [{ ipc: [{ Anyo: 2020, Valor: 100 }, { Anyo: 2022, Valor: 103 }], salarios: [{ Anyo: 2020, Valor: 10000 }, { Anyo: 2022, Valor: 10500 }] }, 'Entre 2020 y 2022, los salarios han ganado un 1,9 %'],
  ])('computes the phrase from both series (%#)', async (d: Data, phrase: string) => {
    const { text } = await get('/', () => d);
    expect(text).toContain(phrase);
  });
  it('reacts to changed data', async () => {
    let d = base;
    const { text } = await get('/', () => d);
    d = { ...base, salarios: [{ Anyo: 2020, Valor: 23000 }, { Anyo: 2022, Valor: 26000 }] };
    const second = await get('/', () => d);
    expect(text).toContain('perdido');
    expect(second.text).toContain('ganado un 6,0 %');
  });
  it('falls back without common years and on failure', async () => {
    const none = await get('/', () => ({ ipc: [{ Anyo: 2020, Valor: 1 }], salarios: [{ Anyo: 2021, Valor: 1 }] }));
    expect(none.text).toContain('No se han podido');
    const app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('x')) }).listen(0);
    servers.push(app);
    const r = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/`);
    expect(await r.text()).toContain('No se han podido');
  });
});

describe('server routes', () => {
  it('serves health and 404', async () => {
    const h = await get('/health', () => base);
    expect(h.text).toBe('ok');
    expect(h.res.headers.get('content-type')).toBe('text/plain');
    expect(h.calls).toHaveLength(0);
    const n = await get('/nope', () => base);
    expect(n.res.status).toBe(404);
    expect(n.text).toBe('Not found');
    expect(n.res.headers.get('content-type')).toBe('text/plain');
    expect((await get('/', () => base, 'POST')).res.status).toBe(404);
  });
  it('starts from env', () => {
    expect(() => start({})).toThrow('INE_MCP_URL');
    const s = start({ INE_MCP_URL: 'https://x', PORT: '18431' });
    servers.push(s);
    expect((s.address() as AddressInfo).port).toBe(18431);
    expect(portOf({})).toBe(8080);
    expect(portOf({ PORT: '9' })).toBe(9);
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    logCall('ine_datos', 'ipc');
    expect(spy).toHaveBeenCalledWith('mcp ipc ine_datos');
    spy.mockRestore();
  });
});
