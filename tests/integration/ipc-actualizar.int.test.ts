import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { avisos } from '../../src/relaciones-view.js';
import { BODY_LIMIT, createDataCache, DATA_PATH, STATE_HEADER, UPDATE_PATH } from '../../src/ipc-route.js';
import { createApp, start } from '../../src/server.js';
import { ipcMcp, ipcMcpServer, SERIE, type IpcMode } from '../ipc-mcp.js';

// FACT-43: descargas a demanda con POST /api/ipc/actualizar (fecha simulada y plazo corto), medidas por HTTP real en
// lo que recibe el navegador: el fichero de datos y los avisos que se dibujan junto al gráfico.
const FALLO_15 = 'Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE';
const DEADLINE = 100;

let app: Server;
let base: string;
let mcp: ReturnType<typeof ipcMcp>;

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mcp = ipcMcp();
  app = createApp({ url: 'u', fetcher: mcp.fetcher }, undefined, undefined, createDataCache(0), { allowFakeDate: true, deadlineMs: DEADLINE }).listen(0);
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

type Rows = Array<{ periodo: string; valor: number }>;

async function update(mode: IpcMode, fecha: string, root = base): Promise<{ status: number; body: Record<string, unknown> }> {
  mcp.set(mode);
  const res = await fetch(root + UPDATE_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fecha }) });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

async function get(root = base): Promise<{ rows: Rows; avisos: string[] }> {
  const res = await fetch(root + DATA_PATH);
  expect(res.status).toBe(200);
  return { rows: (await res.json()) as Rows, avisos: avisos(res.headers.get(STATE_HEADER)) };
}

const pairs = (rows: Rows): Array<[string, number]> => rows.map((r) => [r.periodo, r.valor]);

describe('POST /api/ipc/actualizar: fallos', () => {
  it('HTTP 500 tres días seguidos: mismos 24 periodos y aviso con la fecha de la última descarga correcta', async () => {
    expect(await update('ok', '2026-11-15')).toEqual({ status: 200, body: { ok: true, ultima_descarga: '2026-11-15', fallo: false, cambios: [] } });
    const before = await get();
    expect(pairs(before.rows)).toEqual(SERIE);
    expect(before.avisos).toEqual([]);
    for (const fecha of ['2026-11-16', '2026-11-17', '2026-11-18']) {
      expect(await update('http500', fecha)).toEqual({ status: 200, body: { ok: false, ultima_descarga: '2026-11-15', fallo: true, cambios: [] } });
    }
    const after = await get();
    expect(after.rows).toEqual(before.rows);
    expect(after.avisos).toEqual([FALLO_15]);
    expect((await get()).avisos).toEqual([FALLO_15]);
  });
  it('tiempo agotado: la descarga se da por fallida al cumplirse el plazo y se conservan los datos', async () => {
    await update('ok', '2026-11-15');
    const t0 = Date.now();
    const r = await update('timeout', '2026-11-16');
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(r.body).toMatchObject({ ok: false, ultima_descarga: '2026-11-15' });
    expect(pairs((await get()).rows)).toEqual(SERIE);
  });
  it('un periodo sin valor: no cambia nada y sale el aviso', async () => {
    await update('ok', '2026-11-15');
    expect((await update('sin-valor', '2026-11-16')).body.ok).toBe(false);
    const after = await get();
    expect(pairs(after.rows)).toEqual(SERIE);
    expect(after.avisos).toEqual([FALLO_15]);
  });
  it("'n/d' en el periodo 25 y un valor antiguo distinto: no se guarda nada y solo sale el aviso de fallo", async () => {
    await update('ok', '2026-11-15');
    await update('nd', '2026-11-16');
    const after = await get();
    expect(pairs(after.rows)).toEqual(SERIE);
    expect(after.avisos).toEqual([FALLO_15]);
  });
  it('la primera descarga fallida responde 503 (no hay datos que conservar)', async () => {
    expect(await update('http500', '2026-11-15')).toEqual({ status: 503, body: { ok: false } });
  });
});

describe('POST /api/ipc/actualizar: cambios', () => {
  it('dato nuevo: se mantiene al recargar, lo sustituye noviembre y desaparece con una actualización sin cambios', async () => {
    await update('ok', '2026-11-15');
    expect((await update('ok', '2026-11-16')).body.cambios).toEqual([]);
    expect((await get()).avisos).toEqual([]);
    expect((await update('octubre', '2026-11-17')).body).toMatchObject({ ok: true, cambios: [{ tipo: 'nuevo', periodo: '2026-10' }] });
    expect((await get()).avisos).toEqual(['Dato nuevo: octubre de 2026']);
    expect((await get()).avisos).toEqual(['Dato nuevo: octubre de 2026']);
    await update('noviembre', '2026-11-18');
    const nov = await get();
    expect(nov.avisos).toEqual(['Dato nuevo: noviembre de 2026']);
    expect(nov.rows).toHaveLength(26);
    await update('noviembre', '2026-11-19');
    expect((await get()).avisos).toEqual([]);
  });
  it('dato revisado: aviso con antes y ahora, y el fichero trae el valor nuevo', async () => {
    await update('ok', '2026-11-15');
    await update('revisado', '2026-11-16');
    const r = await get();
    expect(r.avisos).toEqual(['Dato revisado: agosto de 2026, antes 2,1 %, ahora 2,3 %']);
    expect(r.rows.find((x) => x.periodo === '2026-08')).toMatchObject({ valor: 2.3 });
    expect(r.rows).toHaveLength(24);
  });
  it('un fallo después de un dato nuevo deja solo el aviso de fallo', async () => {
    await update('ok', '2026-11-15');
    await update('octubre', '2026-11-16');
    await update('http500', '2026-11-17');
    expect((await get()).avisos).toEqual(['Mostrando el último dato disponible del 16/11/2026: no se pudo actualizar desde el INE']);
  });
});

describe('POST /api/ipc/actualizar: peticiones', () => {
  const post = async (body: string): Promise<number> => (await fetch(base + UPDATE_PATH, { method: 'POST', body })).status;
  it('acepta un cuerpo vacío y rechaza JSON inválido, fechas mal formadas y cuerpos demasiado grandes', async () => {
    expect(await post('')).toBe(200);
    expect(await post('{')).toBe(400);
    expect(await post('{"fecha":"15/11/2026"}')).toBe(400);
    expect(await post(JSON.stringify({ fecha: 'x'.repeat(BODY_LIMIT) }))).toBe(413);
  });
  it('solo responde a POST', async () => {
    expect((await fetch(base + UPDATE_PATH)).status).toBe(404);
  });
});

describe('start(env): variables de la descarga', () => {
  const servers: Array<{ close: () => void }> = [];
  afterEach(() => {
    servers.splice(0).forEach((s) => s.close());
  });
  async function boot(env: NodeJS.ProcessEnv) {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const mcpServer = await ipcMcpServer();
    const server = start({ INE_MCP_URL: mcpServer.url, PORT: '0', INE_CACHE_TTL_SECONDS: '0', ...env }, 20);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    servers.push(mcpServer, server);
    const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    // El doble lleva una sola sesión: se espera a que acabe el calentamiento de la portada.
    while ((await fetch(`${root}/health`)).status !== 200) await new Promise((r) => setTimeout(r, 10));
    return { root, set: mcpServer.set };
  }
  it('con IPC_PERMITIR_FECHA_SIMULADA=1 usa la fecha y con INE_TIMEOUT_SECONDS corta la descarga a tiempo', async () => {
    const { root, set } = await boot({ IPC_PERMITIR_FECHA_SIMULADA: '1', INE_TIMEOUT_SECONDS: '0.2' });
    set('ok');
    const ok = await fetch(root + UPDATE_PATH, { method: 'POST', body: '{"fecha":"2026-11-15"}' });
    expect(await ok.json()).toMatchObject({ ok: true, ultima_descarga: '2026-11-15' });
    set('timeout');
    const t0 = Date.now();
    const failed = await fetch(root + UPDATE_PATH, { method: 'POST', body: '{"fecha":"2026-11-16"}' });
    expect(Date.now() - t0).toBeLessThan(1500);
    expect(await failed.json()).toMatchObject({ ok: false, ultima_descarga: '2026-11-15' });
    const res = await fetch(root + DATA_PATH);
    expect(avisos(res.headers.get(STATE_HEADER))).toEqual([FALLO_15]);
    expect(((await res.json()) as Rows).length).toBe(24);
  });
  it('sin la bandera la fecha del cuerpo se ignora', async () => {
    const { root, set } = await boot({});
    set('ok');
    const res = await fetch(root + UPDATE_PATH, { method: 'POST', body: '{"fecha":"2026-11-15"}' });
    expect(await res.json()).toMatchObject({ ok: true, ultima_descarga: new Date().toISOString().slice(0, 10) });
  });
});
