import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMPARAR_FIELDS, PARO_ID, PARO_PATH, PARO_URL, type Comparar } from './comparar.js';
import { PARO_JSON } from './comparar-snapshot.js';
import { contractErrors } from './serie.js';

const paro = JSON.parse(PARO_JSON) as Comparar;

describe('contrato de «comparar territorios»: tasa de paro por comunidad autónoma', () => {
  it('la respuesta publicada cumple todos los campos documentados', () => {
    expect(contractErrors(paro, COMPARAR_FIELDS)).toEqual([]);
    expect(paro.indicador).toBe(PARO_ID);
    expect(paro.unidad).toBe('%');
    expect(paro.total_territorios).toBe(paro.territorios.length);
  });
  it('trae las 17 comunidades autónomas más Ceuta y Melilla y ningún otro territorio', () => {
    expect(paro.territorios).toHaveLength(19);
    const names = paro.territorios.map((t) => t.nombre);
    expect(new Set(names).size).toBe(19);
    expect(names).toEqual(expect.arrayContaining(['Andalucía', 'Ceuta', 'Melilla']));
    expect(names.filter((n) => /total|nacional|españa/i.test(n))).toEqual([]);
  });
  it('cada territorio tiene al menos 13 trimestres AAAATn con tasas numéricas, del más antiguo al más reciente', () => {
    for (const t of paro.territorios) {
      expect(t.datos.length, t.nombre).toBeGreaterThanOrEqual(13);
      expect(t.datos.map((d) => d.periodo), t.nombre).toEqual(t.datos.map((d) => d.periodo).sort());
      for (const d of t.datos) {
        expect(d.periodo).toMatch(/^\d{4}T[1-4]$/);
        expect(d.valor).toBeGreaterThan(0);
        expect(d.valor).toBeLessThan(100);
      }
    }
  });
  it('la dirección es la del fichero publicado', () => {
    expect(PARO_PATH).toBe('/data/comparar/paro-ccaa.json');
    expect(PARO_URL).toBe('data/comparar/paro-ccaa.json');
    expect(readFileSync(new URL(`../public${PARO_PATH}`, import.meta.url), 'utf8')).toBe(PARO_JSON);
  });
  it('falla si la tasa llega como texto', () => {
    const bad = { ...paro, territorios: [{ ...paro.territorios[0], datos: [{ periodo: '2026T1', valor: '5' }] }] };
    expect(contractErrors(bad, COMPARAR_FIELDS)).not.toEqual([]);
  });
});
