import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compute, sentence } from './compute.js';
import { buildPage, createApp, logCall, portOf, start } from './server.js';
import { fakeMcp, multiSeries, plainSeries, TOGETHER, type Data } from '../tests/fake.js';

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

describe('both series in one ine_datos response', () => {
  it('draws the common years from the right blocks', async () => {
    const { fetcher } = fakeMcp(() => base, TOGETHER);
    const app = createApp({ url: 'u', fetcher }).listen(0);
    servers.push(app);
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/`);
    const text = await res.text();
    expect(text.match(/class="point"/g)).toHaveLength(8);
    const pt = (s: string, y: number, v: string) => `data-series="${s}" data-year="${y}" data-value="${v}"`;
    expect(text).toContain(pt('IPC', 2020, '100.0'));
    expect(text).toContain(pt('Salarios', 2020, '100.0'));
    expect(text).toContain(pt('Salarios', 2021, '102.1'));
    expect(text).toContain(pt('Salarios', 2022, '105.0'));
    expect(text).toContain(pt('Salarios', 2023, '110.0'));
    expect(text).toContain(pt('IPC', 2021, '101.4'));
    expect(text).toContain(pt('IPC', 2023, '115.4'));
    expect(text).not.toContain('data-year="2019"');
    expect(text).not.toContain('data-year="2024"');
    const r = compute(new Map([[2020, 24000], [2023, 26400]]), new Map([[2020, 104], [2023, 120]]));
    expect(r?.change.toFixed(1)).toBe('-4.7');
    expect(text).toContain('perdido un 4,7 %');
    expect(text).toContain(sentence(r!));
  });
});

describe('series selection', () => {
  it.each([
    [108, 26400, 'ganado un 1,9 %'],
    [110.04, 26400, 'ganado un 0,0 %'],
    [112, 26400, 'perdido un 1,8 %'],
  ])('picks the national series (ipc %s)', async (ipc, wage, phrase) => {
    const { text } = await get('/', () => multiSeries(ipc, wage));
    expect(text).toContain(phrase);
    expect(text).not.toContain('15,4');
    expect(text).not.toContain('38,9');
    expect(text).not.toContain('perdido un 0,0');
  });
});

describe('plain labels', () => {
  it('picks the national series without grupo/comunidad words', async () => {
    const { text } = await get('/', () => plainSeries(108, 26400));
    expect(text).toContain('ganado un 1,9 %');
  });
});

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
    expect(calls).toHaveLength(10);
  });
  it('asks the MCP for each series with its own ids', async () => {
    const steps = ['ine_tablas', 'ine_grupos', 'ine_valores', 'ine_datos'];
    const { seen, calls } = await get('/', () => base);
    expect(calls[0]).toBe('ine_operaciones');
    expect(calls[5]).toBe('ine_operaciones');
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
});

describe('phrase and chart are independent', () => {
  it('keeps the phrase when the chart cannot be drawn', async () => {
    const { text } = await get('/', () => ({
      ipc: [{ Anyo: 2020, Valor: 1e-300 }, { Anyo: 2021, Valor: 1e300 }],
      salarios: [{ Anyo: 2020, Valor: 1 }, { Anyo: 2021, Valor: 1 }],
    }));
    expect(text).toContain('perdido un 100,0 %');
    expect(text).not.toContain('<svg');
  });
  it('keeps the chart when the phrase cannot be computed', async () => {
    const { text } = await get('/', () => ({
      ipc: [{ Anyo: 2020, Valor: 100 }, { Anyo: 2021, Valor: 0 }],
      salarios: [{ Anyo: 2020, Valor: 1 }, { Anyo: 2021, Valor: 1 }],
    }));
    expect(text).toContain('No se han podido');
    expect(text).toContain('<svg');
    expect(text).toContain('data-series="IPC" data-year="2021" data-value="0.0"');
  });
});

describe('server fallback', () => {
  it('falls back without common years and on failure', async () => {
    const none = await get('/', () => ({ ipc: [{ Anyo: 2020, Valor: 1 }], salarios: [{ Anyo: 2021, Valor: 1 }] }));
    expect(none.text).toContain('No se han podido');
    expect(none.text).toContain('</p></main>');
    expect(none.text).not.toContain('<svg');
    const app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('x')) }).listen(0);
    servers.push(app);
    const r = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/`);
    const body = await r.text();
    expect(body).toContain('No se han podido');
    expect(body).toContain('</p></main>');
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

describe('sources in page', () => {
  it('renders two source blocks under the chart', async () => {
    const { fetcher } = fakeMcp(() => multiSeries(120, 30000));
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.sources?.match(/class="source"/g)).toHaveLength(2);
    expect(page.sources).toContain('Índice de Precios de Consumo (IPC)');
  });
});
