import { describe, expect, it } from 'vitest';
import type { Piramide } from './piramide.js';
import { pirFrase } from './piramide-view.js';

// FACT-79: la frase de conclusión nombra el territorio elegido (AC-PIR-1-1).
const de = (territorio: string, grupos: Piramide['grupos']): Piramide => ({ territorio, unidad: 'personas', fuente: 'f', fuente_url: 'https://www.ine.es/', fecha_descarga: '2026-12-27', anios: [2010, 2020], grupos });

describe('frase con el territorio', () => {
  it('grupos distintos en los dos años', () => {
    const g = [
      { grupo: '30-34', hombres: [5, 1] as [number, number], mujeres: [5, 1] as [number, number] },
      { grupo: '45-49', hombres: [1, 5] as [number, number], mujeres: [1, 5] as [number, number] },
    ];
    expect(pirFrase(de('Andalucía', g))).toBe('En Andalucía, en 2020 el grupo más poblado es 45-49, frente a 30-34 en 2010.');
  });
  it('el mismo grupo en los dos años', () => {
    expect(pirFrase(de('Andalucía', [{ grupo: '40-44', hombres: [3, 4], mujeres: [3, 4] }]))).toBe('En Andalucía, en 2010 y en 2020 el grupo más poblado es el mismo, 40-44: no cambia.');
  });
  it('quita del nombre del territorio lo que no es texto', () => {
    expect(pirFrase(de('A<b>', [{ grupo: '0-4', hombres: [1, 1], mujeres: [1, 1] }]))).toBe('En Ab, en 2010 y en 2020 el grupo más poblado es el mismo, 0-4: no cambia.');
  });
});
