import { afterEach, describe, expect, it, vi } from 'vitest';
import { PARO, RENTA, type CruceSource } from './cruce.js';
import { createCruceCache, esPlazo, refreshCruce, seedState, type CruceCache } from './cruce-route.js';
import { FECHA_GRABACION_RP, FICHEROS_RP, grabadasRp, rentaParoGrabada } from './grabado.js';
import { PLAZO_INE, withDeadline } from './ipc-state.js';

afterEach(() => {
  vi.restoreAllMocks();
});

const OPTS = { url: 'http://mcp.test/mcp' };
const SEMILLA: CruceSource = {
  fecha_descarga: '2026-12-01',
  indicadores: {
    [RENTA]: { nombre: 'Renta', unidad: '€', fuente: 'R', territorios: { x: { nombre: 'X', datos: { '2024': 9000, '2025': 9500 } } } },
    [PARO]: { nombre: 'Paro', unidad: '%', fuente: 'P', territorios: { x: { nombre: 'X', datos: { '2025': 12.5 } } } },
  },
};
const conSemilla = (): CruceCache => createCruceCache(0, undefined, undefined, () => Promise.resolve(SEMILLA));
const nunca = (): Promise<CruceSource> => new Promise<CruceSource>(() => undefined);

describe('createCruceCache con datos de partida', () => {
  it('guarda la partida en el almacén, sola o con la descarga propia', () => {
    const seed = (): Promise<CruceSource> => Promise.resolve(SEMILLA);
    const download = vi.fn();
    expect(createCruceCache(0, undefined, undefined, seed).store).toEqual({ seed });
    expect(createCruceCache(0, undefined, download, seed).store).toEqual({ download, seed });
    expect(createCruceCache(0, undefined, download).store).toStrictEqual({ download });
  });
});

describe('seedState: los datos de partida, marcados como fallo', () => {
  it('sin partida, undefined y sin nada en el registro', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await seedState({})).toBeUndefined();
    expect(errors).not.toHaveBeenCalled();
  });
  it('con partida, su fuente con su día y fallo', async () => {
    expect(await seedState(conSemilla().store)).toEqual({ source: SEMILLA, fecha: '2026-12-01', fallo: true });
  });
  it('si la partida no se puede leer, undefined y el error en el registro', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const e = new Error('roto');
    expect(await seedState({ seed: () => Promise.reject(e) })).toBeUndefined();
    expect(errors).toHaveBeenCalledWith('renta-paro grabada', e);
  });
});

describe('esPlazo: qué errores son un plazo vencido', () => {
  it('el de la descarga entera y el de una petición, por nombre o por mensaje', async () => {
    expect(esPlazo(await withDeadline(nunca(), 1).catch((e: unknown) => e))).toBe(true);
    expect(esPlazo(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))).toBe(true);
    expect(esPlazo({ name: 'TimeoutError' })).toBe(true);
    expect(esPlazo({ message: PLAZO_INE })).toBe(true);
    expect(PLAZO_INE).toBe('El INE no responde a tiempo');
  });
  it('los demás errores y los valores vacíos, no', () => {
    expect(esPlazo(new Error('MCP respondió 500'))).toBe(false);
    expect(esPlazo(new DOMException('abortado', 'AbortError'))).toBe(false);
    expect(esPlazo({ name: 'Error', message: 'otro' })).toBe(false);
    expect(esPlazo(undefined)).toBe(false);
    expect(esPlazo(null)).toBe(false);
  });
});

describe('refreshCruce: apunta si el INE no respondió a tiempo', () => {
  it('plazo vencido: true; error de otro tipo: false; descarga buena: false', async () => {
    const store = { download: nunca };
    await expect(refreshCruce(OPTS, store, new Date(), 1)).rejects.toThrow(PLAZO_INE);
    expect(store).toEqual({ download: nunca, sinRespuesta: true });
    const otro = { download: (): Promise<CruceSource> => Promise.reject(new Error('formato')) };
    await expect(refreshCruce(OPTS, otro, new Date(), 50)).rejects.toThrow('formato');
    expect(otro).toEqual({ download: otro.download, sinRespuesta: false });
    const bueno = { download: (): Promise<CruceSource> => Promise.resolve(SEMILLA), sinRespuesta: true };
    await refreshCruce(OPTS, bueno, new Date('2026-12-02T10:00:00Z'), 50);
    expect(bueno.sinRespuesta).toBe(false);
  });
});

describe('rentaParoGrabada: la renta y el paro de las respuestas grabadas del MCP real', () => {
  it('los cinco ficheros grabados, en el orden de los pasos, y su día', () => {
    expect(FICHEROS_RP).toEqual(['rp-grabada/step1.json', 'rp-grabada/step2.json', 'rp-grabada/step3.json', 'rp-grabada/step4.json', 'rp-grabada/step5.json']);
    expect(grabadasRp()).toHaveLength(5);
    expect(FECHA_GRABACION_RP.toISOString()).toBe('2026-12-28T00:00:00.000Z');
  });
  it('la descarga completa sobre ellas: 19 territorios por indicador con las cifras del INE, una sola vez', async () => {
    const s = await rentaParoGrabada();
    expect(rentaParoGrabada()).toBe(rentaParoGrabada());
    expect(s.fecha_descarga).toBe('2026-12-28');
    const renta = s.indicadores[RENTA];
    const paro = s.indicadores[PARO];
    expect([Object.keys(renta?.territorios ?? {}).length, Object.keys(paro?.territorios ?? {}).length]).toEqual([19, 19]);
    expect(renta?.territorios.andalucia?.datos['2025']).toBe(13079);
    expect(paro?.territorios.melilla?.datos['2025']).toBeCloseTo(24.82, 10);
    expect(renta?.fuente).toBe('INE – Encuesta de Condiciones de Vida (https://www.ine.es/jaxiT3/Tabla.htm?t=9947)');
  });
});
