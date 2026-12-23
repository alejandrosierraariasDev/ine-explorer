import { describe, expect, it } from 'vitest';
import { CRUCE_FIELDS, cruceOf } from './cruce.js';
import { CRUCE_SOURCE } from './cruce-snapshot.js';
import { contractErrors } from './serie.js';

// Contrato de «cruce» con renta neta media por persona (€) y tasa de paro (%), 17 CCAA + Ceuta y Melilla.
const anios = (id: string, codigo: string): string[] => Object.keys(CRUCE_SOURCE.indicadores[id]?.territorios[codigo]?.datos ?? {});

describe('contrato de «cruce»: renta y paro', () => {
  const ultimo = [...anios('renta-neta-media-persona', 'andalucia')].filter((y) => anios('tasa-paro', 'andalucia').includes(y)).sort().pop() as string;
  const r = cruceOf(CRUCE_SOURCE, `indicador_a=renta-neta-media-persona&indicador_b=tasa-paro&periodo=${ultimo}`);
  it('responde con el contrato documentado y 19 territorios', () => {
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(contractErrors(r.value, CRUCE_FIELDS)).toEqual([]);
    expect(r.value.total_territorios).toBe(19);
    expect(new Set(r.value.territorios.map((t) => t.codigo)).size).toBe(19);
    expect(r.value.indicador_a.unidad).toBe('€');
    expect(r.value.indicador_b.unidad).toBe('%');
    expect(r.value.territorios.map((t) => t.codigo)).toEqual(expect.arrayContaining(['ceuta', 'melilla', 'andalucia']));
  });
  it('los valores son números plausibles', () => {
    if (!r.ok) throw new Error('sin datos');
    for (const t of r.value.territorios) {
      expect(t.valor_a).toBeGreaterThan(5000);
      expect(t.valor_b).toBeGreaterThan(0);
      expect(t.valor_b).toBeLessThan(40);
    }
  });
});
