import { describe, expect, it } from 'vitest';
import { HEAT_SCRIPT } from '../../src/heatmap-page.js';
import { runServed } from '../run-served.js';

// FACT-70: el script servido de la cuadrícula, ejecutado tal cual, con un documento de prueba.
const PERIODOS = Array.from({ length: 12 }, (_, i) => `${2024 + Math.floor(i / 4)}T${(i % 4) + 1}`);
const NOMBRES = ['Andalucía', 'Madrid, Comunidad de', 'Ceuta', 'Melilla'];
const DATA = {
  territorios: NOMBRES.map((nombre, t) => ({
    nombre,
    datos: PERIODOS.filter((p) => !(t === 1 && p === '2026T4')).map((periodo, j) => ({ periodo, valor: 5 + t + j / 10 })),
  })),
};

type Escucha = (ev?: { target?: { tagName?: string } }) => void;

function pagina() {
  const nodo = (): { innerHTML: string; hidden: boolean; clientWidth: number } => ({ innerHTML: '', hidden: true, clientWidth: 640 });
  const escuchas = new Map<string, Escucha>();
  const sel = { marcadas: [true, true, true, true], desde: '0', hasta: '11' };
  const filtros = {
    ...nodo(),
    addEventListener: (tipo: string, f: Escucha) => escuchas.set(tipo, f),
    querySelectorAll: (s: string) => (s === 'select' ? [{ value: PERIODOS[Number(sel.desde)] as string }, { value: PERIODOS[Number(sel.hasta)] as string }] : sel.marcadas.map((checked) => ({ checked, value: '' }))),
  };
  const nodes: Record<string, unknown> = { 'heat-grid': nodo(), 'heat-tabla': nodo(), 'heat-conclusion': nodo(), 'heat-avisos': nodo(), 'heat-mensaje': nodo(), 'heat-filtros': filtros };
  const doc = { getElementById: (id: string) => nodes[id] ?? null };
  const html = (id: string): string => (nodes[id] as { innerHTML: string }).innerHTML;
  const fire = (tipo: string, ev?: { target?: { tagName?: string } }): void => (escuchas.get(tipo) as Escucha)(ev);
  return { doc, html, sel, fire, mensaje: nodes['heat-mensaje'] as { innerHTML: string; hidden: boolean } };
}

const cuenta = (html: string, id: string): number => html.split(`data-testid="${id}"`).length - 1;

async function montar() {
  const p = pagina();
  const fetch = (): Promise<unknown> => Promise.resolve({ ok: true, headers: { get: () => null }, json: () => Promise.resolve(DATA) });
  await runServed(HEAT_SCRIPT, p.doc, fetch, { addEventListener: () => undefined });
  await new Promise((r) => setTimeout(r, 0));
  return p;
}

describe('script servido de la cuadrícula con filtro', () => {
  it('avisa del dato que falta al cargar, aplica cada cambio válido (y el botón) y conserva la última cuadrícula válida', async () => {
    const p = await montar();
    expect(cuenta(p.html('heat-grid'), 'heatmap-row')).toBe(4);
    expect(p.html('heat-avisos')).toContain('data-testid="heatmap-aviso">Dato no disponible en el INE: Madrid (T4 2026).');
    expect(p.html('heat-filtros')).toContain('>Aplicar filtro</button>');
    Object.assign(p.sel, { marcadas: [false, true, true, true], desde: '8', hasta: '11' });
    p.fire('change');
    expect(cuenta(p.html('heat-grid'), 'heatmap-row')).toBe(3);
    p.fire('click', { target: { tagName: 'BUTTON' } });
    expect(cuenta(p.html('heat-grid'), 'heatmap-row')).toBe(3);
    expect(cuenta(p.html('heat-grid'), 'heatmap-col-label')).toBe(4);
    expect(cuenta(p.html('heat-tabla'), 'heatmap-table-row')).toBe(3);
    for (const marcadas of [[false, false, true, true], [false, false, false, true]]) {
      Object.assign(p.sel, { marcadas });
      p.fire('change');
    }
    const valida = p.html('heat-grid');
    expect(cuenta(valida, 'heatmap-row')).toBe(1);
    Object.assign(p.sel, { marcadas: [false, false, false, false] });
    p.fire('change');
    expect(p.html('heat-grid')).toBe(valida);
    expect(p.mensaje).toEqual({ innerHTML: 'Elige al menos 1 territorio.', hidden: false, clientWidth: 640 });
    p.fire('click', { target: { tagName: 'BUTTON' } });
    expect(p.html('heat-grid')).toBe(valida);
    expect(p.html('heat-avisos')).toContain('heatmap-aviso');
  });
});
