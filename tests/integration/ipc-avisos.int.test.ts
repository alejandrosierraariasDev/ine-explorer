import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { avisos } from '../../src/relaciones-view.js';
import { createDataCache, DATA_PATH, STATE_HEADER } from '../../src/ipc-route.js';
import type { Obs } from '../../src/points.js';
import { createApp } from '../../src/server.js';
import { fakeMcp, fixtures, type Fixtures } from '../fake.js';

// FACT-43: la app con el doble del MCP cambiante: los tres fallos (HTTP 500, tiempo agotado, formato) y los dos
// cambios (dato nuevo y revisado), medidos en lo que recibe el navegador: el fichero de datos y su estado.
const MONTHS = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12'];
const SERIES: Array<[string, number | string | undefined]> = [...MONTHS, '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].slice(0, 21).map((p, i) => [p, 1 + i / 10]);
const upTo = (rows: Array<[string, number | string | undefined]>) => (): Fixtures => {
  const fx = fixtures();
  const entry = fx[4].results[0] as unknown as { results: Array<{ Data: Obs[] }> };
  entry.results = [{ Data: rows.map(([p, v]) => ({ Anyo: Number(p.slice(0, 4)), Valor: v as number, Periodo: { Codigo: p.slice(5) } })).reverse() }];
  return fx;
};

let app: Server;
let base: string;
let mode: 'ok' | 'http500' | 'timeout' | 'format-missing' | 'format-nd' | 'new' | 'revised';
const mcp = (): ReturnType<typeof fakeMcp>['fetcher'] => {
  const variants: Record<string, () => Fixtures> = {
    ok: upTo(SERIES),
    new: upTo([...SERIES, ['2026-10', 4]]),
    revised: upTo(SERIES.map(([p, v]) => [p, p === '2026-08' ? 9.9 : v])),
    'format-missing': upTo(SERIES.map(([p, v], i) => [p, i === 3 ? undefined : v])),
    'format-nd': upTo([...SERIES.map(([p, v]): [string, number | string] => [p, p === '2026-01' ? 7 : (v as number)]), ['2026-10', 'n/d']]),
  };
  const fakes = new Map<string, ReturnType<typeof fakeMcp>['fetcher']>();
  return (url, init) => {
    if (mode === 'http500') return Promise.resolve(new Response('boom', { status: 500 }));
    if (mode === 'timeout') return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('timeout'))));
    if (!fakes.has(mode)) fakes.set(mode, fakeMcp(variants[mode]).fetcher);
    return (fakes.get(mode) as ReturnType<typeof fakeMcp>['fetcher'])(url, init);
  };
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mode = 'ok';
  const fetcher = mcp();
  app = createApp({ url: 'u', fetcher, timeoutMs: 50 }, undefined, undefined, createDataCache(0)).listen(0);
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterEach(() => {
  app.close();
  vi.restoreAllMocks();
});

async function get(): Promise<{ rows: Array<{ periodo: string; valor: number }>; avisos: string[] }> {
  const res = await fetch(base + DATA_PATH);
  expect(res.status).toBe(200);
  return { rows: (await res.json()) as Array<{ periodo: string; valor: number }>, avisos: avisos(res.headers.get(STATE_HEADER)) };
}

describe('avisos de actualización del IPC', () => {
  it('sin cambios ni fallos no hay ningún aviso', async () => {
    expect((await get()).avisos).toEqual([]);
    expect((await get()).avisos).toEqual([]);
  });
  it.each(['http500', 'timeout', 'format-missing', 'format-nd'] as const)('con %s se conservan los datos y sale el aviso con la fecha de la última descarga buena', async (failing) => {
    const before = await get();
    expect(before.rows).toHaveLength(21);
    mode = failing;
    const after = await get();
    expect(after.rows).toEqual(before.rows);
    const day = new Date().toISOString().slice(0, 10).split('-').reverse().join('/');
    expect(after.avisos).toEqual([`Mostrando el último dato disponible del ${day}: no se pudo actualizar desde el INE`]);
    mode = failing;
    expect((await get()).avisos).toHaveLength(1);
  });
  it('un periodo nuevo da «Dato nuevo» y la siguiente actualización sin cambios lo quita', async () => {
    await get();
    mode = 'new';
    const r = await get();
    expect(r.rows).toHaveLength(22);
    expect(r.avisos).toEqual(['Dato nuevo: octubre de 2026']);
    mode = 'ok';
    expect((await get()).avisos).toEqual([]);
  });
  it('un valor distinto da «Dato revisado» con el antes y el ahora, y se muestra el valor nuevo', async () => {
    await get();
    mode = 'revised';
    const r = await get();
    expect(r.rows.find((x) => x.periodo === '2026-08')).toMatchObject({ valor: 9.9 });
    expect(r.avisos).toEqual(['Dato revisado: agosto de 2026, antes 2,9 %, ahora 9,9 %']);
  });
  it('un fallo es una actualización: quita el aviso de cambio anterior y deja solo el de fallo', async () => {
    await get();
    mode = 'new';
    await get();
    mode = 'http500';
    const day = new Date().toISOString().slice(0, 10).split('-').reverse().join('/');
    expect((await get()).avisos).toEqual([`Mostrando el último dato disponible del ${day}: no se pudo actualizar desde el INE`]);
    mode = 'new';
    expect((await get()).avisos).toEqual([]);
  });
});
