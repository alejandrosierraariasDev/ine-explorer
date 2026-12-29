import { describe, expect, it, vi } from 'vitest';
import { fakeRes } from '../tests/fake-res.js';
import { TERRITORIOS } from './ocupados.js';
import { bootPiramide, PIRAMIDE_SCRIPT, PIRAMIDE_SCRIPT_ESTATICO, PIRAMIDE_STYLE } from './piramide-page.js';
import { cacheDe, createPiramideTerritorios, pedidoDe, servePiramidePedido } from './piramide-route.js';
import { piramideCachesOf } from './server.js';
import { PIRAMIDE_FUNCTIONS, PIRAMIDE_LOADER, pirCargar, pirUrlFija, type PirControl, type PirEl } from './piramide-view.js';
import type { Piramide } from './piramide.js';

// FACT-94: la web estática no lee los parámetros de la consulta: su script pide los ficheros fijos de cada territorio y años.
const datos = (anios: [number, number]): Piramide => ({ territorio: 'Galicia', unidad: 'personas', fuente: 'INE', fuente_url: 'u', fecha_descarga: 'd', anios, grupos: [] });

function control(fijos: boolean | undefined): { ctl: PirControl; pedidas: string[] } {
  const pedidas: string[] = [];
  const piezas = { estilo: '', url: 'data/piramide/espana.json', territorios: [], ...(fijos === undefined ? {} : { fijos }) };
  const load = (u: string): Promise<{ datos: Piramide; estado: unknown }> => {
    pedidas.push(u);
    return Promise.resolve({ datos: datos([1991, 2011]), estado: null });
  };
  return { ctl: { bloque: {} as PirEl, piezas, load, n: 0 }, pedidas };
}

describe('ficheros fijos de la pirámide', () => {
  it('el fichero fijo de un territorio y dos años, junto al de España', () => {
    expect(pirUrlFija('data/piramide/espana.json', 'castilla-y-leon', [1991, 2011])).toBe('data/piramide/castilla-y-leon/1991-2011.json');
    expect(pirUrlFija('/x/data/piramide/espana.json', 'espana', [2026, 1971])).toBe('/x/data/piramide/espana/2026-1971.json');
  });
  it('con ficheros fijos pide el fichero de la selección; si no, la consulta con sus parámetros', async () => {
    const sel = { slug: 'galicia', anios: [1991, 2011] as [number, number] };
    const fijo = control(true);
    expect((await pirCargar(fijo.ctl, sel)).datos.anios).toEqual([1991, 2011]);
    const consulta = control(false);
    await pirCargar(consulta.ctl, sel);
    const sinMarca = control(undefined);
    await pirCargar(sinMarca.ctl, sel);
    expect([fijo.pedidas, consulta.pedidas, sinMarca.pedidas]).toEqual([
      ['data/piramide/galicia/1991-2011.json'],
      ['data/piramide/galicia.json?anio1=1991&anio2=2011'],
      ['data/piramide/galicia.json?anio1=1991&anio2=2011'],
    ]);
  });
  it('el script de la web estática arranca con los ficheros fijos; el de la app, sin ellos', () => {
    const piezas = { estilo: PIRAMIDE_STYLE, url: 'data/piramide/espana.json', territorios: TERRITORIOS };
    expect(bootPiramide(true)).toBe(`montarPiramide(document,${JSON.stringify({ ...piezas, fijos: true })},${PIRAMIDE_LOADER},window);`);
    expect(bootPiramide(false)).toBe(`montarPiramide(document,${JSON.stringify(piezas)},${PIRAMIDE_LOADER},window);`);
    expect(PIRAMIDE_SCRIPT_ESTATICO.endsWith(`\n${bootPiramide(true)}})();\n`)).toBe(true);
    expect(PIRAMIDE_SCRIPT.endsWith(`\n${bootPiramide(false)}})();\n`)).toBe(true);
    expect(PIRAMIDE_SCRIPT_ESTATICO.replace(bootPiramide(true), '')).toBe(PIRAMIDE_SCRIPT.replace(bootPiramide(false), ''));
  });
  it('el script publica las funciones de los ficheros fijos', () => {
    expect(PIRAMIDE_FUNCTIONS).toContain(pirUrlFija);
    expect(PIRAMIDE_FUNCTIONS).toContain(pirCargar);
  });
});

describe('dato de partida de la consulta de un territorio', () => {
  it('la caché de una consulta guarda su dato de partida al crearse, y la misma caché se reutiliza', () => {
    const t = createPiramideTerritorios();
    const seed = (): Promise<Piramide> => Promise.resolve(datos([1971, 2026]));
    const c = cacheDe(t, 'galicia|undefined', seed);
    expect(c.store.seed).toBe(seed);
    expect(cacheDe(t, 'galicia|undefined')).toBe(c);
    expect(cacheDe(t, 'otra').store.seed).toBeUndefined();
  });
  it('el dato de partida de España ofrece los mismos años grabados que los demás territorios', async () => {
    expect((await piramideCachesOf({}).piramide.store.seed?.())?.anios_disponibles).toEqual([1971, 1991, 2011, 2026]);
  });
  it('con el INE caído, un territorio y años grabados se sirven grabados; otros años, 503', async () => {
    const opts = { url: 'u', fetcher: (): Promise<Response> => Promise.reject(new Error('caído')) };
    const t = createPiramideTerritorios();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const grabada = fakeRes();
    await servePiramidePedido(opts, t, pedidoDe('/data/piramide/navarra.json?anio1=1991&anio2=2026') as NonNullable<ReturnType<typeof pedidoDe>>, grabada.res, 1000);
    const body = JSON.parse(String(grabada.out.body)) as Piramide;
    expect([grabada.out.status, body.territorio, body.anios]).toEqual([200, 'Navarra', [1991, 2026]]);
    const otra = fakeRes();
    await servePiramidePedido(opts, t, pedidoDe('/data/piramide/navarra.json?anio1=1990&anio2=2026') as NonNullable<ReturnType<typeof pedidoDe>>, otra.res, 1000);
    expect(otra.out.status).toBe(503);
    vi.restoreAllMocks();
  });
});
