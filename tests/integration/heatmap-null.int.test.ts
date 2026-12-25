import { describe, expect, it } from 'vitest';
import { HEAT_SCRIPT } from '../../src/heatmap-page.js';
import { runServed } from '../run-served.js';

// El script servido, tal cual, con una respuesta en la que Madrid trae el último trimestre con `valor: null`.
const PERIODOS = ['2026T1', '2026T2', '2026T3', '2026T4'];
const DATA = {
  territorios: ['Andalucía', 'Madrid, Comunidad de', 'Ceuta'].map((nombre, t) => ({
    nombre,
    datos: PERIODOS.map((periodo, j) => ({ periodo, valor: t === 1 && j === 3 ? null : 5 + t + j / 10 })),
  })),
};

describe('script servido de la cuadrícula con un valor null', () => {
  it('avisa de que a Madrid le falta el dato y pinta la celda sin dato', async () => {
    const nodo = (): { innerHTML: string; clientWidth: number } => ({ innerHTML: '', clientWidth: 640 });
    const nodes: Record<string, { innerHTML: string }> = { 'heat-grid': nodo(), 'heat-avisos': nodo(), 'heat-tabla': nodo() };
    const doc = { getElementById: (id: string) => nodes[id] ?? null };
    const fetch = (): Promise<unknown> => Promise.resolve({ ok: true, headers: { get: () => null }, json: () => Promise.resolve(DATA) });
    await runServed(HEAT_SCRIPT, doc, fetch, { addEventListener: () => undefined });
    await new Promise((r) => setTimeout(r, 0));
    expect(nodes['heat-avisos']?.innerHTML).toBe('<p class="notice rel-aviso" data-testid="heatmap-aviso">Dato no disponible en el INE: Madrid (T4 2026).</p>');
    expect(nodes['heat-grid']?.innerHTML).toContain('data-territory="Madrid, Comunidad de" data-period="2026T4" data-value=""');
    expect(nodes['heat-tabla']?.innerHTML).toContain('sin dato');
  });
});
