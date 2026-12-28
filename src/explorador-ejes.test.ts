// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { EXPLORADOR_ORDEN, INDICADORES } from './explorador-page.js';
import { montarExp, type ElementoExp } from './explorador-view.js';
import { PARO, RENTA } from './cruce.js';

/** Respuesta de «cruce» como la del fichero propio: A = renta (valor_a), B = paro (valor_b). */
const CRUCE = {
  periodo: '2025',
  territorios: [
    { nombre: 'Murcia', valor_a: 12554, valor_b: 11.2 },
    { nombre: 'Madrid', valor_a: 19923, valor_b: 9.1 },
    { nombre: 'Ceuta y Melilla', valor_a: 14000, valor_b: 24.82 },
    { nombre: 'Navarra', valor_a: 18000, valor_b: 7.3 },
  ],
};

const elemento = (value = ''): ElementoExp => ({ value, innerHTML: '', addEventListener: () => undefined });

async function pintar(a: string, b: string): Promise<SVGSVGElement> {
  const [ea, eb, salida] = [elemento(a), elemento(b), elemento()];
  const ids: Record<string, ElementoExp> = { 'exp-a': ea, 'exp-b': eb, 'exp-salida': salida };
  const cargar = (ruta: string): Promise<unknown> => Promise.resolve(ruta.endsWith('periodos.json') ? { periodos: ['2024', '2025'] } : CRUCE);
  montarExp({ getElementById: (id) => ids[id] ?? null }, cargar, EXPLORADOR_ORDEN, Object.fromEntries(INDICADORES));
  await new Promise((r) => setTimeout(r, 0));
  const div = document.createElement('div');
  div.innerHTML = salida.innerHTML;
  return div.querySelector('svg') as SVGSVGElement;
}

/** Título y marcas de cada eje: x (abajo) e y (girado). */
function ejes(svg: SVGSVGElement): { x: string[]; y: string[] } {
  const marcas = Array.from(svg.querySelectorAll('.exp-marca'), (t) => t.textContent);
  const titulos = Array.from(svg.querySelectorAll('.exp-titulo-eje'), (t) => t.textContent);
  return { x: [titulos[0] ?? '', ...marcas.slice(0, 2).map(String)], y: [titulos[1] ?? '', ...marcas.slice(2).map(String)] };
}

describe('Explorador: cada eje lleva el nombre del indicador cuyos valores muestra', () => {
  it('tasa de paro (A) en x con cifras de paro y renta (B) en y con cifras de renta', async () => {
    const svg = await pintar(PARO, RENTA);
    expect(ejes(svg)).toEqual({ x: ['Tasa de paro', '7,3', '24,8'], y: ['Renta neta media', '12554', '19923'] });
    expect(svg.getAttribute('aria-label')).toBe('Dispersión por territorio: Tasa de paro frente a Renta neta media');
    expect(svg.querySelectorAll('[data-testid="grafico-punto"]')).toHaveLength(4);
    expect(svg.querySelectorAll('[data-testid="chart-point"]')).toHaveLength(4);
  });
  it('renta (A) en x con cifras de renta y tasa de paro (B) en y con cifras de paro', async () => {
    const svg = await pintar(RENTA, PARO);
    expect(ejes(svg)).toEqual({ x: ['Renta neta media', '12554', '19923'], y: ['Tasa de paro', '7,3', '24,8'] });
  });
});
