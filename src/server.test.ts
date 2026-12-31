import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPage, createApp, createPageCache, loadFresh, logCall, portOf, serieTtlOf, start, ttlOf, warmUntilReady, warmUp, WARMUP_BUDGET_MS, WARMUP_CRUCE_INTENTOS, WARMUP_PAUSE_MS } from './server.js';
import type { Fetcher } from './mcp.js';
import { fakeIneSplit, fakeMcp, fixtures, isEpaCall } from '../tests/fake.js';
import { PARO_WARM_ATTEMPTS } from './ipc-route.js';
import { renderContratoDoc } from './contrato-page.js';
import { COMPARAR, COMPARAR_JSON } from './comparar-snapshot.js';
import { CRUCE_EJEMPLO } from './cruce-snapshot.js';
import { COMPARAR_PATH } from './comparar.js';
import { IPC_FILTROS_PATH, IPC_FILTROS_SCRIPT } from './ipc-filtros-page.js';
import { PIRAMIDE_SCRIPT, PIRAMIDE_SCRIPT_PATH } from './piramide-page.js';
import { DATA_PATH, UPDATE_PATH } from './ipc-route.js';
import { DISPERSION_FILTROS_PATH, DISPERSION_FILTROS_SCRIPT } from './dispersion-filtros.js';
import { HEAT_PORTADA_PATH, HEAT_PORTADA_SCRIPT } from './heatmap-portada-page.js';
import { REGISTRO_SNIPPET, RESPALDO_SNIPPET } from './offline.js';

const servers: Array<{ close: () => unknown }> = [];

/** ¿Es una llamada de la renta y el paro de «cruce»? Su paso 1 busca, entre otras, la ECV. */
const isCruceCall = (a: Record<string, unknown>): boolean => (a.queries as string[] | undefined)?.includes('ECV') === true;

/**
 * Llamadas a herramientas del doble, separadas: las de la portada y el IPC, las del calentamiento de la tasa de paro
 * (EPA) y las de la renta y el paro, que `start` hace después de la portada y antes de dar la app por lista (este doble
 * no tiene ninguna de las dos: falla cada vez en el paso 1).
 */
const ipcCalls = (args: Array<Record<string, unknown>>): number => args.filter((a) => !isEpaCall(a)).length;
const paroTries = (args: Array<Record<string, unknown>>): number => args.filter((a) => isEpaCall(a) && !isCruceCall(a)).length;
const cruceTries = (args: Array<Record<string, unknown>>): number => args.filter(isCruceCall).length;

/** Lo que llega al MCP durante el calentamiento de `start`: la portada (5 pasos) y un paso 1 por intento de cada flujo. */
function expectWarm(args: Array<Record<string, unknown>>): void {
  expect(ipcCalls(args)).toBe(5);
  expect(paroTries(args)).toBe(PARO_WARM_ATTEMPTS);
  expect(cruceTries(args)).toBe(WARMUP_CRUCE_INTENTOS);
}
afterEach(() => servers.splice(0).forEach((s) => s.close()));

/**
 * Espera a que la app arrancada con `start` diga que está lista (portada y renta y paro calentados) y devuelve su
 * dirección. Las llamadas que se cuentan después son solo las de las visitas.
 */
async function ready(s: { address: () => unknown }, realFetch: typeof fetch): Promise<string> {
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  await vi.waitFor(async () => expect((await realFetch(`${base}/health`)).status).toBe(200), { timeout: 1500, interval: 5 });
  return base;
}

/** Un puerto libre que da el sistema, para no chocar con otro proceso que use uno fijo. */
async function freePort(): Promise<number> {
  const srv = createServer();
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address() as AddressInfo;
  await new Promise((r) => srv.close(r));
  return port;
}

async function get(path: string, method = 'GET') {
  const { fetcher, calls } = fakeMcp();
  const app = createApp({ url: 'u', fetcher }).listen(0);
  servers.push(app);
  const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`, { method });
  return { res, text: await res.text(), calls };
}

describe('server routes', () => {
  it('serves the page with five calls, briefly cacheable and dated (offline without service worker)', async () => {
    const antes = Math.floor(Date.now() / 1000) * 1000;
    const { res, text, calls } = await get('/?x=1');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('private, max-age=300');
    const fecha = Date.parse(String(res.headers.get('last-modified')));
    expect(fecha).toBeGreaterThanOrEqual(antes);
    expect(fecha).toBeLessThanOrEqual(Date.now());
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
    const u = await get('/api/ipc/actualizar');
    expect(u.res.status).toBe(404);
    expect(u.calls).toHaveLength(0);
  });
  it('starts from env and warms up', async () => {
    expect(() => start({})).toThrow('INE_MCP_URL');
    const fetchMock = vi.fn(() => Promise.reject(new Error('offline')));
    vi.stubGlobal('fetch', fetchMock);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const port = await freePort();
    const s = start({ INE_MCP_URL: 'https://x', PORT: String(port) });
    servers.push(s);
    await vi.waitFor(() => expect(err).toHaveBeenCalled(), { timeout: 1500, interval: 5 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]).toEqual(['https://x', expect.anything()]);
    vi.unstubAllGlobals();
    err.mockRestore();
    expect((s.address() as AddressInfo).port).toBe(port);
    expect(portOf({})).toBe(8080);
    expect(portOf({ PORT: '9' })).toBe(9);
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    logCall('ine_select_operation', 'ipc');
    expect(spy).toHaveBeenCalledWith('mcp ipc ine_select_operation');
    spy.mockRestore();
  });
});

describe('ttlOf', () => {
  it('reads CACHE_TTL_SECONDS in seconds with a one hour default', () => {
    expect(ttlOf({})).toBe(3_600_000);
    expect(ttlOf({ CACHE_TTL_SECONDS: '45' })).toBe(45_000);
    expect(ttlOf({ CACHE_TTL_SECONDS: '1.5' })).toBe(1500);
    expect(ttlOf({ CACHE_TTL_SECONDS: '0' })).toBe(0);
    expect(ttlOf({ CACHE_TTL_SECONDS: ' 0 ' })).toBe(0);
    for (const bad of ['', '   ', '-5', '-0.5', 'abc', 'Infinity']) expect(ttlOf({ CACHE_TTL_SECONDS: bad })).toBe(3_600_000);
  });
  it('prefers INE_CACHE_TTL_SECONDS and falls back to CACHE_TTL_SECONDS when empty', () => {
    expect(ttlOf({ INE_CACHE_TTL_SECONDS: '1' })).toBe(1000);
    expect(ttlOf({ INE_CACHE_TTL_SECONDS: ' 2 ', CACHE_TTL_SECONDS: '45' })).toBe(2000);
    expect(ttlOf({ INE_CACHE_TTL_SECONDS: '0', CACHE_TTL_SECONDS: '45' })).toBe(0);
    expect(ttlOf({ INE_CACHE_TTL_SECONDS: '', CACHE_TTL_SECONDS: '45' })).toBe(45_000);
    expect(ttlOf({ INE_CACHE_TTL_SECONDS: '  ', CACHE_TTL_SECONDS: '45' })).toBe(45_000);
    expect(ttlOf({ INE_CACHE_TTL_SECONDS: '' })).toBe(3_600_000);
    expect(ttlOf({ INE_CACHE_TTL_SECONDS: 'abc', CACHE_TTL_SECONDS: '45' })).toBe(3_600_000);
  });
});

describe('serieTtlOf', () => {
  it('reads SERIE_CACHE_TTL_SECONDS and otherwise falls back to the page ttl', () => {
    expect(serieTtlOf({})).toBe(3_600_000);
    expect(serieTtlOf({ SERIE_CACHE_TTL_SECONDS: '1' })).toBe(1000);
    expect(serieTtlOf({ SERIE_CACHE_TTL_SECONDS: ' 0 ', CACHE_TTL_SECONDS: '45' })).toBe(0);
    expect(serieTtlOf({ SERIE_CACHE_TTL_SECONDS: '2', INE_CACHE_TTL_SECONDS: '9' })).toBe(2000);
    expect(serieTtlOf({ CACHE_TTL_SECONDS: '45' })).toBe(45_000);
    expect(serieTtlOf({ INE_CACHE_TTL_SECONDS: '7', CACHE_TTL_SECONDS: '45' })).toBe(7000);
    for (const bad of ['', '   ', '-1', 'abc', 'Infinity']) expect(serieTtlOf({ SERIE_CACHE_TTL_SECONDS: bad, CACHE_TTL_SECONDS: '45' })).toBe(45_000);
  });
  it('start asks the MCP again for the serie once SERIE_CACHE_TTL_SECONDS expires', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const realFetch = globalThis.fetch;
    const { fetcher, ipc: { args } } = fakeIneSplit();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? fetcher(url, init) : realFetch(url, init)));
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const toolCalls = () => ipcCalls(args);
    try {
      const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0', SERIE_CACHE_TTL_SECONDS: '1' }, 1);
      servers.push(s);
      const serie = `${await ready(s, realFetch)}/data/serie/ipc-general/espana.json`;
      expectWarm(args);
      const warm = toolCalls();
      expect((await realFetch(serie)).status).toBe(200);
      expect(toolCalls()).toBe(warm + 5);
      expect((await realFetch(serie)).status).toBe(200);
      expect(toolCalls()).toBe(warm + 5);
      vi.advanceTimersByTime(1001);
      expect((await realFetch(serie)).status).toBe(200);
      expect(toolCalls()).toBe(warm + 10);
    } finally {
      log.mockRestore();
      err.mockRestore();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

describe('start: pirámide de partida', () => {
  it('si el INE no da la población, sirve la pirámide de las respuestas grabadas marcada como no actualizada', async () => {
    const realFetch = globalThis.fetch;
    const { fetcher } = fakeIneSplit();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? fetcher(url, init) : realFetch(url, init)));
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0' }, 1);
      servers.push(s);
      const res = await realFetch(`${await ready(s, realFetch)}/data/piramide/espana.json`);
      expect(res.status).toBe(200);
      expect((JSON.parse(String(res.headers.get('x-ipc-estado'))) as { fallo: boolean }).fallo).toBe(true);
      const body = (await res.json()) as { anios: number[]; grupos: unknown[] };
      expect(body.anios).toEqual([1971, 2026]);
      expect(body.grupos).toHaveLength(18);
    } finally {
      log.mockRestore();
      err.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});

describe('ttlOf disabled cache', () => {
  it('with ttl 0 every visit asks the MCP again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const realFetch = globalThis.fetch;
    const { fetcher, ipc: { args } } = fakeIneSplit();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? fetcher(url, init) : realFetch(url, init)));
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const toolCalls = () => ipcCalls(args);
    try {
      const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0', CACHE_TTL_SECONDS: '0' }, 1);
      servers.push(s);
      const base = `${await ready(s, realFetch)}/`;
      expectWarm(args);
      const warm = toolCalls();
      await (await realFetch(base)).text();
      expect(toolCalls()).toBe(warm + 5);
      await (await realFetch(base)).text();
      expect(toolCalls()).toBe(warm + 10);
    } finally {
      log.mockRestore();
      err.mockRestore();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

describe('ttlOf warm-up entry', () => {
  it('start uses the configured ttl for the warm-up entry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const realFetch = globalThis.fetch;
    const { fetcher, ipc: { args } } = fakeIneSplit();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? fetcher(url, init) : realFetch(url, init)));
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0', CACHE_TTL_SECONDS: '1' }, 1);
      servers.push(s);
      await vi.waitFor(() => expect(ipcCalls(args)).toBe(5));
      await vi.waitFor(() => expect(paroTries(args)).toBe(PARO_WARM_ATTEMPTS));
      const base = `${await ready(s, realFetch)}/`;
      expectWarm(args);
      await (await realFetch(base)).text();
      expect(ipcCalls(args)).toBe(5);
      vi.advanceTimersByTime(1001);
      await (await realFetch(base)).text();
      expect(ipcCalls(args)).toBeGreaterThan(5);
    } finally {
      log.mockRestore();
      err.mockRestore();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

describe('INE_CACHE_TTL_SECONDS', () => {
  it('start uses INE_CACHE_TTL_SECONDS for the warm-up entry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const realFetch = globalThis.fetch;
    const { fetcher, ipc: { args } } = fakeIneSplit();
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? fetcher(url, init) : realFetch(url, init)));
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const toolCalls = () => ipcCalls(args);
    try {
      const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0', INE_CACHE_TTL_SECONDS: '1' }, 1);
      servers.push(s);
      const base = `${await ready(s, realFetch)}/`;
      expectWarm(args);
      await (await realFetch(base)).text();
      expect(toolCalls()).toBe(5);
      vi.advanceTimersByTime(1001);
      await (await realFetch(base)).text();
      expect(toolCalls()).toBeGreaterThan(5);
    } finally {
      log.mockRestore();
      err.mockRestore();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

describe('buildPage', () => {
  it('puts the two source blocks right after the chart figure', async () => {
    const { fetcher } = fakeMcp();
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.chart).toMatch(/<\/figure><section class="sources"/);
    expect(page.chart.match(/<article class="source"/g)).toHaveLength(2);
  });
  it('falls back on failure and logs the error', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const page = await buildPage({ url: 'u', fetcher: () => Promise.reject(new Error('x')) });
    expect(page).toEqual({ phrase: 'Datos no disponibles: el INE no responde en este momento.', chart: '', notice: '' });
    expect(spy).toHaveBeenCalledWith('buildPage', expect.any(Error));
    spy.mockRestore();
  });
  it('falls back when the MCP answers without common years', async () => {
    const fx = fixtures();
    for (const d of fx[4].results[1]?.results[0]?.Data ?? []) d.Anyo = 1999;
    const { fetcher } = fakeMcp(() => fx);
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.chart).toBe('');
    expect(page.phrase).toContain('Datos no disponibles');
  });
});

describe('buildPage with changed MCP answers', () => {
  it('shows the new IPC table name and latest period', async () => {
    const fx = fixtures();
    fx[1].results_by_operation[0]!.tables[0]!.Nombre = 'Tabla de prueba IPC';
    const ipc = fx[4].results[0]!;
    ipc.source.table.name = 'Tabla de prueba IPC';
    const data = ipc.results[0]!.Data;
    for (const d of data) { d.Anyo = Number(d.Anyo) - 1; d.Fecha = String(d.Fecha).replace(/^\d{4}/, String(d.Anyo)); }
    data.unshift({ ...data[0]!, Fecha: '2025-11-01T00:00:00.000+01:00', Anyo: 2025, Periodo: { Codigo: '11', Nombre: 'M11' } });
    const { fetcher } = fakeMcp(() => fx);
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.chart).toMatch(/<a [^>]*>Tabla de prueba IPC<\/a>/);
    expect(page.chart).toContain('noviembre 2025');
  });
  it('shows the new salaries operation, link and filter and none of the old ones', async () => {
    const fx = JSON.parse(JSON.stringify(fixtures()).replaceAll('6030', '99999')) as ReturnType<typeof fixtures>;
    fx[0].operations.find((o) => o.Id === 303)!.Nombre = 'Operación de prueba';
    fx[2].results_by_table[1]!.selected_variables = [{ Id: 1, Nombre: 'Sector' }];
    const sal = fx[4].results[1]!;
    sal.source.operation.name = 'Operación de prueba';
    sal.source.applied_filters = ['9:5'];
    fx[3].results = [...fx[3].results.slice(0, 2), { table_id: '99999', group_id: '1', selected_values: [{ Id: 5, FK_Variable: 9, Nombre: 'Servicios' }] }];
    const { fetcher } = fakeMcp(() => fx);
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.chart).toContain('Operación de prueba');
    expect(page.chart).toContain('href="https://www.ine.es/jaxiT3/Tabla.htm?t=99999"');
    expect(page.chart).toContain('Sector: Servicios');
    for (const old of ['Encuesta Trimestral de Coste Laboral', 'Sectores de actividad CNAE 2009', 'Componentes del coste']) expect(page.chart).not.toContain(old);
  });
});

describe('warmUp', () => {
  it('runs the full flow once before the first visit', async () => {
    const { fetcher, calls, methods } = fakeMcp();
    await expect(warmUp({ url: 'u', fetcher })).resolves.toBeUndefined();
    expect(calls).toHaveLength(5);
    expect(methods[0]).toBe('initialize');
  });
});

describe('buildPage stale notice', () => {
  const now = new Date('2026-12-13T00:00:00Z');
  it('is empty with fresh data', async () => {
    const { fetcher } = fakeMcp();
    expect((await buildPage({ url: 'u', fetcher }, now)).notice).toBe('');
  });
  it('warns when data is three years old', async () => {
    const fx = fixtures();
    for (const e of fx[4].results) {
      for (const d of e.results[0]!.Data) { d.Anyo = Number(d.Anyo) - 3; d.Fecha = String(d.Fecha).replace(/^\d{4}/, String(d.Anyo)); }
    }
    const { fetcher } = fakeMcp(() => fx);
    const page = await buildPage({ url: 'u', fetcher }, now);
    expect(page.notice).toContain('datos antiguos');
    expect(page.notice).toContain('desactualizados');
    expect(page.notice).toMatch(/El último dato publicado es de \S+ 2023\./);
  });
});

describe('page cache', () => {
  it('asks the MCP only on the first visit and serves identical pages', async () => {
    const { fetcher, calls } = fakeMcp();
    const app = createApp({ url: 'u', fetcher }).listen(0);
    servers.push(app);
    const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}/`;
    const first = await (await fetch(url)).text();
    expect(calls).toHaveLength(5);
    for (let i = 0; i < 9; i++) expect(await (await fetch(url)).text()).toBe(first);
    expect(calls).toHaveLength(5);
  });
  it('refreshes after the ttl and does not cache failures', async () => {
    let t = 0;
    const cache = createPageCache(1000, () => t);
    const { fetcher, ipc: { methods } } = fakeIneSplit();
    await warmUp({ url: 'u', fetcher }, cache);
    await warmUp({ url: 'u', fetcher }, cache);
    expect(methods.filter((m) => m === 'initialize')).toHaveLength(1);
    t = 1000;
    await warmUp({ url: 'u', fetcher }, cache);
    expect(methods.filter((m) => m === 'initialize')).toHaveLength(2);
    const bad = createPageCache();
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing = vi.fn(() => Promise.reject(new Error('down')));
    await warmUp({ url: 'u', fetcher: failing }, bad);
    await warmUp({ url: 'u', fetcher: failing }, bad);
    expect(failing).toHaveBeenCalledTimes(2);
    err.mockRestore();
  });
});

describe('page cache with incomplete pages', () => {
  async function initsAfterTwoWarmUps(fx: ReturnType<typeof fixtures>) {
    const { fetcher, methods } = fakeMcp(() => fx);
    const cache = createPageCache();
    await warmUp({ url: 'u', fetcher }, cache);
    await warmUp({ url: 'u', fetcher }, cache);
    return methods.filter((m) => m === 'initialize');
  }
  it('does not cache a page with a chart but without a phrase', async () => {
    const fx = fixtures();
    for (const d of fx[4].results[0]!.results[0]!.Data) if (d.Anyo === 2026) d.Valor = 0;
    const page = await buildPage({ url: 'u', fetcher: fakeMcp(() => fx).fetcher });
    expect(page.phrase).toContain('Datos no disponibles');
    expect(page.chart).not.toBe('');
    expect(await initsAfterTwoWarmUps(fx)).toHaveLength(2);
  });
  it('does not cache a page with a phrase but without a chart', async () => {
    const fx = fixtures();
    for (const d of fx[4].results[0]!.results[0]!.Data) if (d.Anyo === 2025) d.Valor = 1e308;
    const page = await buildPage({ url: 'u', fetcher: fakeMcp(() => fx).fetcher });
    expect(page.phrase).toContain('frente al IPC');
    expect(page.chart).toBe('');
    expect(await initsAfterTwoWarmUps(fx)).toHaveLength(2);
  });
});

describe('htmlOf', () => {
  it('renders once per page object and sets content-length', async () => {
    const { htmlOf } = await import('./server.js');
    const page = { phrase: 'ñ frase', chart: '', notice: '' };
    const a = htmlOf(page);
    expect(htmlOf(page)).toBe(a);
    expect(a.toString('utf8')).toContain('ñ frase');
    expect(htmlOf({ ...page })).not.toBe(a);
    const { res, text } = await get('/');
    expect(res.headers.get('content-length')).toBe(String(Buffer.byteLength(text)));
  });
});

describe('key figure on the page', () => {
  it('adds the signed figure on a good load and renders it', async () => {
    const { htmlOf } = await import('./server.js');
    const { fetcher } = fakeMcp();
    const page = await buildPage({ url: 'u', fetcher });
    expect(page.figure?.text).toMatch(/^[+\u2212]\d+,\d %$/);
    expect(page.phrase).toContain(`un ${page.figure!.text.slice(1)} de poder`);
    const html = htmlOf(page).toString('utf8');
    expect(html).toContain(`<p class="key-figure key-figure--${page.figure!.trend}" data-testid="dato-clave">${page.figure!.text}</p>`);
  });
  it('serves the figure on the home page', async () => {
    const { text } = await get('/');
    expect(text).toContain('class="key-figure key-figure--');
  });
});

/** MCP que no responde mientras `down` es true (como un MCP aún arrancando) y después sirve las respuestas grabadas. */
function coldMcp() {
  const { fetcher: ine, ipc: fake } = fakeIneSplit();
  const state = { down: true, attempts: 0 };
  const fetcher: Fetcher = (url, init) => {
    if (!state.down) return ine(url, init);
    state.attempts++;
    return Promise.reject(new Error('down'));
  };
  return { fake, state, fetcher };
}

const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);
const tick = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
/** Espera con reloj real: `vi.waitFor` adelanta el reloj falso en cada sondeo y aquí la fecha la mueve el test. */
async function until(check: () => boolean | Promise<boolean>): Promise<void> {
  for (let i = 0; i < 300 && !(await check()); i++) await tick(2);
  expect(await check()).toBe(true);
}

describe('health while the app warms up', () => {
  async function health(ready: boolean) {
    const app = createApp({ url: 'u', fetcher: fakeMcp().fetcher }, createPageCache(), { ready }).listen(0);
    servers.push(app);
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/health`);
    return { status: res.status, type: res.headers.get('content-type'), text: await res.text() };
  }
  it('answers 503 until the app is ready and 200 afterwards', async () => {
    expect(await health(false)).toEqual({ status: 503, type: 'text/plain', text: 'starting' });
    expect(await health(true)).toEqual({ status: 200, type: 'text/plain', text: 'ok' });
  });
  it('is ready by default, without a warm-up', async () => {
    const { res, text } = await get('/health');
    expect(res.status).toBe(200);
    expect(text).toBe('ok');
  });
});

describe('warmUntilReady', () => {
  it('retries until a complete page is stored and then stops', async () => {
    const err = quiet();
    const { fake, state, fetcher } = coldMcp();
    const cache = createPageCache();
    const giveUp = vi.fn(() => {
      if (state.attempts === 2) state.down = false;
      return false;
    });
    await warmUntilReady({ url: 'u', fetcher }, cache, giveUp, 1);
    expect(state.attempts).toBe(2);
    expect(err).toHaveBeenCalledTimes(2);
    expect(fake.methods.filter((m) => m === 'initialize')).toHaveLength(1);
    expect(fake.calls).toHaveLength(5);
    expect(cache.store.good?.page.chart).toContain('<svg');
    expect(giveUp).toHaveBeenCalledTimes(3);
    err.mockRestore();
  });
  it('does not try at all when it has to give up from the start', async () => {
    const { state, fetcher } = coldMcp();
    await warmUntilReady({ url: 'u', fetcher }, createPageCache(), () => true, 1);
    expect(state.attempts).toBe(0);
  });
  it('gives up when told to, leaving no page stored', async () => {
    const err = quiet();
    const { state, fetcher } = coldMcp();
    const cache = createPageCache();
    await warmUntilReady({ url: 'u', fetcher }, cache, () => state.attempts >= 3, 1);
    expect(state.attempts).toBe(3);
    expect(cache.store.good).toBeUndefined();
    err.mockRestore();
  });
});

describe('warmUntilReady pause', () => {
  it('waits the default pause between two attempts', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const err = quiet();
    const { state, fetcher } = coldMcp();
    try {
      const done = warmUntilReady({ url: 'u', fetcher }, createPageCache(), () => state.attempts >= 2);
      await vi.advanceTimersByTimeAsync(WARMUP_PAUSE_MS - 1);
      expect(state.attempts).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(state.attempts).toBe(2);
      await vi.advanceTimersByTimeAsync(WARMUP_PAUSE_MS);
      await expect(done).resolves.toBeUndefined();
      expect(WARMUP_PAUSE_MS).toBe(2000);
    } finally {
      err.mockRestore();
      vi.useRealTimers();
    }
  });
});

const PAUSE = 5;

/** Arranca la app con `start` contra un MCP que aún no responde; la fecha es falsa y solo la mueve el test. */
function boot() {
  vi.useFakeTimers({ toFake: ['Date'] });
  const realFetch = globalThis.fetch;
  const mcp = coldMcp();
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === 'https://mcp' ? mcp.fetcher(url, init) : realFetch(url, init)));
  const silenced = [quiet(), vi.spyOn(console, 'log').mockImplementation(() => undefined)];
  const s = start({ INE_MCP_URL: 'https://mcp', PORT: '0' }, PAUSE);
  servers.push(s);
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const status = async (): Promise<number> => (await realFetch(`${base}/health`)).status;
  const home = async (): Promise<string> => (await realFetch(`${base}/`)).text();
  const restore = () => {
    silenced.forEach((spy) => spy.mockRestore());
    vi.unstubAllGlobals();
    vi.useRealTimers();
  };
  return { ...mcp, s, status, home, restore };
}

describe('start: health follows the warm-up', () => {
  it('is 503 while the MCP is not answering and the first visit after 200 has the chart', async () => {
    const { fake, state, status, home, restore } = boot();
    try {
      expect(await status()).toBe(503);
      await until(() => state.attempts >= 2);
      expect(await status()).toBe(503);
      state.down = false;
      await until(async () => (await status()) === 200);
      const flows = fake.methods.filter((m) => m === 'initialize').length;
      const html = await home();
      expect(html).toContain('<svg');
      expect(html).toContain('data-testid="marcador-ipc"');
      expect(html).toContain('data-testid="marcador-salarios"');
      expect(fake.methods.filter((m) => m === 'initialize')).toHaveLength(flows);
      // Una sesión para la portada, una por intento de la tasa de paro y una por intento de la renta y el paro (este
      // MCP de prueba no tiene ninguna de las dos).
      expect(flows).toBe(1 + PARO_WARM_ATTEMPTS + WARMUP_CRUCE_INTENTOS);
      expectWarm(fake.args);
    } finally {
      restore();
    }
  });
});

describe('start: when the MCP never answers', () => {
  it('becomes ready without data once the warm-up budget is over, and stops retrying', async () => {
    const { state, status, home, restore } = boot();
    try {
      vi.advanceTimersByTime(WARMUP_BUDGET_MS - 1);
      const before = state.attempts;
      await until(() => state.attempts >= before + 2);
      expect(await status()).toBe(503);
      vi.advanceTimersByTime(1);
      await until(async () => (await status()) === 200);
      const after = state.attempts;
      await tick(PAUSE * 6);
      expect(state.attempts).toBe(after);
      expect(await home()).toContain('Datos no disponibles');
      expect(WARMUP_BUDGET_MS).toBe(60_000);
    } finally {
      restore();
    }
  });

  it('stops retrying when the server is closed', async () => {
    const { state, s, restore } = boot();
    try {
      await until(() => state.attempts >= 2);
      await new Promise((resolve) => s.close(resolve));
      const closed = state.attempts;
      await tick(PAUSE * 6);
      expect(state.attempts).toBe(closed);
    } finally {
      restore();
    }
  });
});

describe('favicon y theme-color', () => {
  it('la portada declara icono SVG y theme-color igual al fondo, y el icono responde 200', async () => {
    const { renderPage, FAVICON_PATH, FAVICON_SVG } = await import('./render.js');
    const html = renderPage('x');
    expect(html).toContain(`<link rel="icon" type="image/svg+xml" href="${FAVICON_PATH}">`);
    expect(html).toContain('<meta name="description" content="IPC y salarios">');
    expect(html).toContain('<meta name="theme-color" content="#121416">');
    expect(html).toContain('--color-bg:#121416');
    const app = createApp({ url: 'http://127.0.0.1:1/mcp' });
    servers.push(app);
    await new Promise<void>((r) => app.listen(0, r));
    const { port } = app.address() as { port: number };
    const res = await fetch(`http://127.0.0.1:${port}${FAVICON_PATH}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml');
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400');
    const body = await res.text();
    expect(body).toBe(FAVICON_SVG);
    expect(body).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 32 32">.+<\/svg>$/);
  });

  it('el icono declara su tamaño en bytes', async () => {
    const { FAVICON_PATH, FAVICON_SVG } = await import('./render.js');
    const { res } = await get(FAVICON_PATH);
    expect(res.headers.get('content-length')).toBe(String(Buffer.byteLength(FAVICON_SVG)));
  });

  it('el icono solo se sirve por GET: otro método da 404', async () => {
    const { FAVICON_PATH } = await import('./render.js');
    const p = await get(FAVICON_PATH, 'POST');
    expect(p.res.status).toBe(404);
    expect(p.text).toBe('Not found');
  });
});

describe('fuentes autoalojadas (REQ-DIS-6)', () => {
  const font = (name: string): Buffer => readFileSync(new URL(`../public/fonts/${name}`, import.meta.url));
  async function bytes(path: string, method = 'GET') {
    const app = createApp({ url: 'http://127.0.0.1:1/mcp' }).listen(0);
    servers.push(app);
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`, { method });
    return { res, body: Buffer.from(await res.arrayBuffer()) };
  }

  it('sirve cada fuente desde el propio sitio, como WOFF2, entera y con caché', async () => {
    for (const name of ['fraunces.woff2', 'geist.woff2']) {
      const { res, body } = await bytes(`/fonts/${name}?v=1`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('font/woff2');
      expect(res.headers.get('cache-control')).toBe('public, max-age=86400');
      expect(res.headers.get('content-length')).toBe(String(font(name).length));
      expect(body.equals(font(name))).toBe(true);
    }
  });

  it('no consulta al INE para servir una fuente', async () => {
    const { res, calls } = await get('/fonts/geist.woff2');
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(0);
  });

  it('solo por GET y solo las fuentes de la hoja: lo demás bajo /fonts/ da 404', async () => {
    expect((await bytes('/fonts/geist.woff2', 'POST')).res.status).toBe(404);
    for (const path of ['/fonts/', '/fonts/otra.woff2', '/fonts/OFL-Geist.txt', '/fonts/..%2Fpackage.json', '/geist.woff2']) {
      const { res, body } = await bytes(path);
      expect(res.status).toBe(404);
      expect(body.toString()).toBe('Not found');
    }
  });

  it('la portada servida pide las dos fuentes con rutas relativas a ella', async () => {
    const { text } = await get('/');
    expect(text.match(/url\(([^)]*)\)/g)).toEqual(['url(fonts/fraunces.woff2)', 'url(fonts/geist.woff2)']);
  });
});

describe('script de exploración del gráfico', () => {
  it('se sirve desde el propio sitio como JavaScript, entero y con caché, y la portada con gráfico lo pide', async () => {
    const app = createApp({ url: 'http://127.0.0.1:1/mcp' }).listen(0);
    servers.push(app);
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/explore.js`);
    const file = readFileSync(new URL('../public/explore.js', import.meta.url), 'utf8');
    const servido = `${RESPALDO_SNIPPET}\n${file}${REGISTRO_SNIPPET}`;
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('public, max-age=86400');
    expect(await res.text()).toBe(servido);
    const { text } = await get('/');
    expect(text.split('<script src="explore.js" defer></script>').length - 1).toBe(text.includes('data-testid="chart-ipc"') ? 1 : 0);
  });
  it('sirve el script del gráfico del IPC de la portada como JavaScript', async () => {
    const app = createApp({ url: 'http://127.0.0.1:1/mcp' }).listen(0);
    servers.push(app);
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}/ipc-portada.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
  });
});

describe('contrato y cruce por HTTP', () => {
  it('sirve el ejemplo real de cruce', async () => {
    const { res, text, calls } = await get('/cruce?indicador_a=ipc-indice&indicador_b=coste-salarial&periodo=2025');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-length')).toBe(String(Buffer.byteLength(text)));
    expect(text).toBe(JSON.stringify(CRUCE_EJEMPLO, null, 2));
    expect(calls).toHaveLength(0);
  });
  it('400 sin parámetros y 404 sin datos del periodo', async () => {
    const a = await get('/cruce');
    expect(a.res.status).toBe(400);
    expect(JSON.parse(a.text)).toEqual({ error: 'Faltan parámetros: indicador_a, indicador_b y periodo' });
    const b = await get('/cruce?indicador_a=ipc-indice&indicador_b=coste-salarial&periodo=1900');
    expect(b.res.status).toBe(404);
    expect(JSON.parse(b.text)).toEqual({ error: 'Sin datos de ese periodo' });
  });
  it('cruce solo responde a GET', async () => {
    const { res, text } = await get('/cruce', 'POST');
    expect(res.status).toBe(404);
    expect(text).toBe('Not found');
  });
  it('publica el documento del contrato con y sin extensión', async () => {
    for (const path of ['/contrato.html', '/contrato']) {
      const { res, text } = await get(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(text).toBe(renderContratoDoc(COMPARAR, CRUCE_EJEMPLO));
    }
  });
  it('publica la respuesta de comparar', async () => {
    expect(COMPARAR_PATH).toBe('/data/comparar/ipc-general.json');
    const { res, text } = await get('/data/comparar/ipc-general.json');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(text).toBe(COMPARAR_JSON);
  });
});

describe('loadFresh', () => {
  it('invalidates the serie cache only when the page brings complete data', async () => {
    // Se restaura al acabar: un espía que sobrevive al test suma sus llamadas al `quiet()` de los tests siguientes.
    const err = quiet();
    try {
      const ok = { get: vi.fn(), invalidate: vi.fn(), store: {} };
      const loaded = await loadFresh({ url: 'u', fetcher: fakeMcp().fetcher }, createPageCache(), ok, new Date('2026-12-01T00:00:00Z'));
      expect(loaded.cacheable).toBe(true);
      expect(ok.invalidate).toHaveBeenCalledTimes(1);
      const failing: Fetcher = () => Promise.resolve(new Response('boom', { status: 500 }));
      const ko = { get: vi.fn(), invalidate: vi.fn(), store: {} };
      const cache = createPageCache();
      const fallback = await loadFresh({ url: 'u', fetcher: failing }, cache, ko);
      expect(fallback.cacheable).toBe(false);
      expect(ko.invalidate).not.toHaveBeenCalled();
      expect(cache.store.good).toBeUndefined();
      expect(err).toHaveBeenCalledWith('buildPage', expect.any(Error));
    } finally {
      err.mockRestore();
    }
  });
});

describe('scripts de los filtros del IPC y de la pirámide', () => {
  it('se sirven por GET como JavaScript, con su contenido exacto', async () => {
    const f = await get(IPC_FILTROS_PATH);
    expect([f.res.status, f.res.headers.get('content-type'), f.text]).toEqual([200, 'text/javascript; charset=utf-8', IPC_FILTROS_SCRIPT]);
    const p = await get(PIRAMIDE_SCRIPT_PATH);
    expect([p.res.status, p.res.headers.get('content-type'), p.text]).toEqual([200, 'text/javascript; charset=utf-8', PIRAMIDE_SCRIPT]);
    const r = await get(DISPERSION_FILTROS_PATH);
    expect([r.res.status, r.res.headers.get('content-type'), r.text]).toEqual([200, 'text/javascript; charset=utf-8', DISPERSION_FILTROS_SCRIPT]);
    const h = await get(HEAT_PORTADA_PATH);
    expect([h.res.status, h.res.headers.get('content-type'), h.text]).toEqual([200, 'text/javascript; charset=utf-8', HEAT_PORTADA_SCRIPT]);
  });
  it('la cuadrícula de calor de la portada se sirve como JavaScript, con su contenido exacto', async () => {
    const h = await get(HEAT_PORTADA_PATH);
    expect([h.res.status, h.res.headers.get('content-type'), h.text]).toEqual([200, 'text/javascript; charset=utf-8', HEAT_PORTADA_SCRIPT]);
  });
  it('un PUT o un DELETE a la consulta del IPC o a la descarga dan 404, sin llamar al INE', async () => {
    for (const [path, method] of [[DATA_PATH, 'PUT'], [UPDATE_PATH, 'PUT'], [DATA_PATH, 'DELETE']] as const) {
      const r = await get(path, method);
      expect([r.res.status, r.text, r.calls.length]).toEqual([404, 'Not found', 0]);
    }
  });
  it('un POST que no es la descarga a demanda da el 404 de cualquier ruta desconocida, sin llamar al INE', async () => {
    expect(UPDATE_PATH).toBe('/api/ipc/actualizar');
    const d = await get(DATA_PATH, 'POST');
    expect([d.res.status, d.text, d.calls.length]).toEqual([404, 'Not found', 0]);
    const u = await get(UPDATE_PATH, 'PUT');
    expect([u.res.status, u.text, u.calls.length]).toEqual([404, 'Not found', 0]);
  });
});
