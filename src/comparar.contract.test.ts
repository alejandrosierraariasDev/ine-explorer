import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fakeEpaMcp } from '../tests/fake.js';
import { COMPARAR_FIELDS, PARO_CONTRATO_PATH, PARO_CONTRATO_URL, PARO_ID, PARO_PATH, PARO_URL, type Comparar } from './comparar.js';
import { createDataCache } from './ipc-route.js';
import { createApp, createPageCache } from './server.js';
import { contractErrors } from './serie.js';

// Contrato de «comparar territorios» para la tasa de paro: la respuesta que sirve la app (capa de datos, MCP del INE
// con las formas grabadas de la EPA), no un fichero.
let paro: Comparar;
let state: string | null;
let type: string | null;

beforeAll(async () => {
  const app = createApp({ url: 'u', fetcher: fakeEpaMcp().fetcher }, createPageCache(), { ready: true }, createDataCache(), { paro: createDataCache() }).listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${PARO_PATH}`);
    expect(res.status).toBe(200);
    state = res.headers.get('x-ipc-estado');
    type = res.headers.get('content-type');
    paro = (await res.json()) as Comparar;
  } finally {
    app.close();
  }
});

afterAll(() => {
  paro = undefined as unknown as Comparar;
});

describe('contrato de «comparar territorios»: tasa de paro por comunidad autónoma', () => {
  it('la respuesta servida es JSON y cumple todos los campos documentados', () => {
    expect(type).toBe('application/json; charset=utf-8');
    expect(contractErrors(paro, COMPARAR_FIELDS)).toEqual([]);
    expect(paro.indicador).toBe(PARO_ID);
    expect(paro.unidad).toBe('%');
    expect(paro.fuente).toContain('https://www.ine.es/jaxiT3/Tabla.htm?t=');
    expect(paro.fecha_descarga).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(paro.total_territorios).toBe(paro.territorios.length);
  });
  it('trae las 17 comunidades autónomas más Ceuta y Melilla y ningún otro territorio', () => {
    expect(paro.territorios).toHaveLength(19);
    const names = paro.territorios.map((t) => t.nombre);
    expect(new Set(names).size).toBe(19);
    expect(new Set(paro.territorios.map((t) => t.codigo)).size).toBe(19);
    expect(names).toEqual(expect.arrayContaining(['Andalucía', 'Ceuta', 'Melilla']));
    expect(names.filter((n) => /total|nacional|españa/i.test(n))).toEqual([]);
  });
  it('cada territorio tiene más de 12 trimestres AAAATn con tasas numéricas, del más antiguo al más reciente', () => {
    for (const t of paro.territorios) {
      expect(t.datos.length, t.nombre).toBeGreaterThan(12);
      expect(t.datos.map((d) => d.periodo), t.nombre).toEqual(t.datos.map((d) => d.periodo).sort((a, b) => a.localeCompare(b)));
      for (const d of t.datos) {
        expect(d.periodo).toMatch(/^\d{4}T[1-4]$/);
        expect(typeof d.valor).toBe('number');
      }
    }
  });
  it('lleva el estado de la descarga y su dirección es la publicada', () => {
    expect(JSON.parse(String(state))).toMatchObject({ fallo: false, cambios: [] });
    expect(PARO_PATH).toBe('/comparar/paro-ccaa.json');
    expect(PARO_URL).toBe('comparar/paro-ccaa.json');
    expect(PARO_CONTRATO_PATH).toBe(`/data/comparar/${PARO_ID}.json`);
    expect(PARO_CONTRATO_URL).toBe('data/comparar/paro-ccaa.json');
  });
  it('falla si la tasa llega como texto', () => {
    const bad = { ...paro, territorios: [{ ...paro.territorios[0], datos: [{ periodo: '2026T1', valor: '5' }] }] };
    expect(contractErrors(bad, COMPARAR_FIELDS)).not.toEqual([]);
  });
});
