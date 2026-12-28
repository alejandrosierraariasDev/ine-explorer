import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rentaParoMcp, paroDe, rentaDe } from '../tests/renta-paro-mcp.js';
import { cruceAnioPath, CRUCE_EXAMPLE_URL, CRUCE_PERIODOS_PATH, CRUCE_RENTA_PARO_PATH, PARO, RENTA, type CruceSource } from './cruce.js';
import { CRUCE_SOURCE } from './cruce-snapshot.js';
import { combinedSource, createCruceCache, CRUCE_STATE_HEADER, estadoCruce, needsRentaParo, refreshCruce, type CruceCache } from './cruce-route.js';
import type { Fetcher } from './mcp.js';
import { createApp } from './server.js';

afterEach(() => {
  vi.restoreAllMocks();
});

const URL_RP = `/cruce?indicador_a=${RENTA}&indicador_b=${PARO}&periodo=2022`;
const opts = (fetcher: Fetcher) => ({ url: 'http://mcp.test/mcp', fetcher });
const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

type Got = { status: number; estado: string | null; type: string | null; cache: string | null; text: string };

async function get(fetcher: Fetcher, paths: string[], cruce: CruceCache = createCruceCache()): Promise<Got[]> {
  const app = createApp(opts(fetcher), undefined, undefined, undefined, { deadlineMs: 1000, cruce }).listen(0);
  const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
  try {
    const out = [];
    for (const p of paths) {
      const res = await fetch(base + p);
      out.push({ status: res.status, estado: res.headers.get(CRUCE_STATE_HEADER), type: res.headers.get('content-type'), cache: res.headers.get('cache-control'), text: await res.text() });
    }
    return out;
  } finally {
    app.close();
  }
}

describe('cruce-route: descarga, último dato bueno y estado', () => {
  it('needsRentaParo: solo si algún indicador es renta o paro', () => {
    expect(needsRentaParo(`indicador_a=${RENTA}&indicador_b=x`)).toBe(true);
    expect(needsRentaParo(`indicador_a=x&indicador_b=${PARO}`)).toBe(true);
    expect(needsRentaParo('indicador_a=ipc-indice&indicador_b=coste-salarial')).toBe(false);
    expect(needsRentaParo(undefined)).toBe(false);
  });
  it('combinedSource suma a los datos publicados los descargados, con la fecha de la descarga', () => {
    const source: CruceSource = { fecha_descarga: '2026-01-02', indicadores: { [RENTA]: { nombre: 'R', unidad: '€', fuente: 'F', territorios: {} } } };
    const c = combinedSource({ source, fecha: '2026-01-02', fallo: false }, CRUCE_SOURCE);
    expect(c.fecha_descarga).toBe('2026-01-02');
    expect(Object.keys(c.indicadores)).toEqual([...Object.keys(CRUCE_SOURCE.indicadores), RENTA]);
    expect(estadoCruce({ source, fecha: '2026-01-02', fallo: true })).toEqual({ ultima_descarga: '2026-01-02', fallo: true });
  });
  it('refreshCruce: bien → se publica y se cachea; mal con datos anteriores → los mismos con fallo; mal sin datos → error', async () => {
    const errors = quiet();
    const mcp = rentaParoMcp();
    const store = {};
    await expect(refreshCruce(opts(mcp.fetcher), store, new Date('2026-12-20T10:00:00Z'))).resolves.toMatchObject({ cacheable: true, value: { fecha: '2026-12-20', fallo: false } });
    mcp.fail(true);
    const bad = await refreshCruce(opts(mcp.fetcher), store, new Date('2026-12-21T10:00:00Z'));
    expect(bad).toMatchObject({ cacheable: false, value: { fecha: '2026-12-20', fallo: true } });
    expect(bad.value.source.indicadores[RENTA]?.territorios['aragon']?.datos['2022']).toBe(rentaDe(1, 2022));
    expect(errors).toHaveBeenCalledWith('renta-paro', expect.any(Error));
    await expect(refreshCruce(opts(mcp.fetcher), {}, new Date())).rejects.toThrow('500');
  });
});

describe('cruce-route: rutas de la app', () => {
  it('«cruce» con renta y paro y el fichero propio responden lo mismo, con el estado de la descarga', async () => {
    const [q, f] = await get(rentaParoMcp().fetcher, [URL_RP, CRUCE_RENTA_PARO_PATH]);
    expect(q?.status).toBe(200);
    expect(f?.text).toBe(q?.text);
    const body = JSON.parse(String(q?.text)) as { periodo: string; total_territorios: number; territorios: Array<{ codigo: string; valor_a: number; valor_b: number }> };
    expect(body.periodo).toBe('2022');
    expect(body.total_territorios).toBe(19);
    expect(body.territorios.find((t) => t.codigo === 'ceuta')).toMatchObject({ valor_a: rentaDe(17, 2022), valor_b: paroDe(17, 2022) });
    expect(JSON.parse(String(q?.estado))).toMatchObject({ fallo: false });
    expect(f?.estado).toBe(q?.estado);
    expect([q?.type, q?.cache]).toEqual(['application/json; charset=utf-8', 'no-store']);
    expect(CRUCE_STATE_HEADER).toBe('x-cruce-estado');
  });
  it('el fichero de cada año es la respuesta de «cruce» de ese año, de la misma caché; sin datos del año, 404', async () => {
    const [q, f, sin, anios] = (await get(rentaParoMcp().fetcher, [`/cruce?indicador_a=${RENTA}&indicador_b=${PARO}&periodo=2021`, cruceAnioPath('2021'), cruceAnioPath('2023'), CRUCE_PERIODOS_PATH])) as [Got, Got, Got, Got];
    expect([anios.status, (JSON.parse(anios.text) as { periodos: string[] }).periodos, anios.estado]).toStrictEqual([200, ['2021', '2022'], q.estado]);
    expect([f.status, f.text, f.estado]).toStrictEqual([200, q.text, q.estado]);
    expect((JSON.parse(f.text) as { periodo: string }).periodo).toBe('2021');
    expect(sin.status).toBe(404);
  });
});

describe('cruce-route: método y periodos sin datos', () => {
  it('solo atiende GET', async () => {
    const app = createApp(opts(rentaParoMcp().fetcher)).listen(0);
    const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
    try {
      expect((await fetch(base + URL_RP, { method: 'POST' })).status).toBe(404);
      expect((await fetch(base + CRUCE_RENTA_PARO_PATH, { method: 'POST' })).status).toBe(404);
      expect((await fetch(base + cruceAnioPath('2021'), { method: 'POST' })).status).toBe(404);
    } finally {
      app.close();
    }
  });
  it('los demás indicadores salen de los datos publicados, sin descargar nada ni cabecera de estado', async () => {
    const mcp = rentaParoMcp();
    const [r, bad] = await get(mcp.fetcher, [CRUCE_EXAMPLE_URL, '/cruce?indicador_a=ipc-indice&indicador_b=nada&periodo=2025']);
    expect(r?.status).toBe(200);
    expect(r?.estado).toBeNull();
    expect(bad?.status).toBe(400);
    expect(mcp.calls).toEqual([]);
  });
  it('periodo sin datos → 404; indicador desconocido → 400; sin descarga posible → 503', async () => {
    const errors = quiet();
    const [vacio, desconocido] = await get(rentaParoMcp().fetcher, [URL_RP.replace('2022', '1990'), `/cruce?indicador_a=${RENTA}&indicador_b=nada&periodo=2022`]);
    expect([vacio?.status, vacio?.text]).toEqual([404, '{"error":"Sin datos de ese periodo"}']);
    expect(desconocido?.status).toBe(400);
    const caido = rentaParoMcp();
    caido.fail(true);
    const [a, b] = await get(caido.fetcher, [URL_RP, CRUCE_RENTA_PARO_PATH]);
    expect([a?.status, a?.text, a?.type, b?.status]).toEqual([503, 'Datos no disponibles', 'text/plain', 503]);
    expect(errors).toHaveBeenCalledWith('renta-paro', expect.any(Error));
  });
  it('si las series no comparten ningún año, el fichero propio responde 404', async () => {
    const mcp = rentaParoMcp({ renta: (i, y) => rentaDe(i, y), paro: () => 'x' });
    const cruce = createCruceCache();
    const store = cruce.store;
    store.last = { fecha: '2026-01-01', fallo: false, source: { fecha_descarga: '2026-01-01', indicadores: { [RENTA]: { nombre: 'R', unidad: '€', fuente: 'F', territorios: { a: { nombre: 'A', datos: { '2020': 1 } } } }, [PARO]: { nombre: 'P', unidad: '%', fuente: 'G', territorios: { a: { nombre: 'A', datos: { '2021': 1 } } } } } } };
    quiet();
    const [f] = await get(mcp.fetcher, [CRUCE_RENTA_PARO_PATH], cruce);
    expect(f?.status).toBe(404);
    expect(JSON.parse(String(f?.estado))).toEqual({ ultima_descarga: '2026-01-01', fallo: true });
  });
});

describe('createCruceCache: vigencia con el reloj dado', () => {
  it('usa el reloj que se le pasa para saber si lo guardado sigue vigente, y empieza sin datos', async () => {
    let ahora = 0;
    const cruce = createCruceCache(1000, () => ahora);
    expect(cruce.store).toEqual({});
    const load = vi.fn(() => Promise.resolve({ value: { source: CRUCE_SOURCE, fecha: '2026-01-01', fallo: false }, cacheable: true }));
    await cruce.get(load);
    ahora = 999;
    await cruce.get(load);
    expect(load).toHaveBeenCalledTimes(1);
    ahora = 1001;
    await cruce.get(load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe('cruce-route: ficheros propios del par IPC y ocupados totales', () => {
  it('sirve los periodos en común y la respuesta de cada año, sin descargar nada', async () => {
    const mcp = rentaParoMcp();
    const [p, y, sin, raro] = await get(mcp.fetcher, ['/data/cruce/ipc/ocupados-total/periodos.json', '/data/cruce/ipc/ocupados-total/2025.json', '/data/cruce/ipc/ocupados-total/2019.json', '/data/cruce/ipc/nada/periodos.json']);
    expect(JSON.parse((p as Got).text)).toMatchObject({ periodos: ['2024', '2025', '2026'] });
    const c = JSON.parse((y as Got).text) as { territorios: { nombre: string; valor_a: number; valor_b: number }[] };
    expect(c.territorios.map((t) => t.nombre)).toEqual(['España']);
    expect((sin as Got).status).toBe(404);
    expect((raro as Got).status).toBe(404);
    expect((p as Got).type).toBe('application/json; charset=utf-8');
  });
  it('servePar: una ruta que no es de un par da 404', async () => {
    const { servePar } = await import('./cruce-route.js');
    const res = { writeHead: vi.fn(), end: vi.fn() };
    res.writeHead.mockReturnValue(res);
    await servePar(opts(vi.fn()), createCruceCache(), '/otra', res as never);
    expect(res.writeHead.mock.calls[0]?.[0]).toBe(404);
  });
});
