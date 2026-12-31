import { describe, expect, it } from 'vitest';
import { heatAvisos, heatCapas, heatGrid, heatNames, type HeatLayout } from './heatmap-view.js';

const L: HeatLayout = { w: 600, l: 100, t: 20, cw: 30, ch: 12, gridH: 36, modo: 0, ax: 22, h: 100 };
const P = ['2024T1', '2024T2', '2024T3'];
const datos = (base: number): Array<{ periodo: string; valor: number }> => P.map((periodo, j) => ({ periodo, valor: base + j }));

describe('capas de la cuadrícula: cada una encima de su celda', () => {
  it('una celda que no es la primera: posición y tamaño exactos', () => {
    const g = heatGrid({ territorios: [{ nombre: 'A', datos: datos(1) }, { nombre: 'B', datos: datos(5) }] });
    const html = heatCapas(g, L);
    expect(html).toContain('<rect class="heat-capa" data-testid="paro-cell" data-row="2" data-col="3" data-territory="B" data-period="2024T3" data-value="7" data-highlighted="false" data-active="false" x="160" y="32" width="28" height="10"/>');
  });
  it('las capas de dos celdas van seguidas, sin nada entre ellas', () => {
    const g = heatGrid({ territorios: [{ nombre: 'A', datos: [{ periodo: '2024T1', valor: 2.5 }, { periodo: '2024T2', valor: 3 }] }] });
    expect(heatCapas(g, L)).toBe(
      '<g><rect class="heat-capa" data-testid="paro-cell" data-row="1" data-col="1" data-territory="A" data-period="2024T1" data-value="2.5" data-highlighted="false" data-active="false" x="100" y="20" width="28" height="10"/>' +
        '<rect class="heat-capa" data-testid="paro-cell" data-row="1" data-col="2" data-territory="A" data-period="2024T2" data-value="3" data-highlighted="false" data-active="false" x="130" y="20" width="28" height="10"/></g>' +
        '<rect class="heat-indicador" data-testid="paro-focus-indicator" display="none" x="0" y="0" width="1" height="1" fill="none"/>',
    );
  });
  it('salida completa de una cuadrícula de una celda', () => {
    const g = heatGrid({ territorios: [{ nombre: 'A', datos: [{ periodo: '2024T1', valor: 2.5 }] }] });
    expect(heatCapas(g, L)).toBe(
      '<g><rect class="heat-capa" data-testid="paro-cell" data-row="1" data-col="1" data-territory="A" data-period="2024T1" data-value="2.5" data-highlighted="false" data-active="false" x="100" y="20" width="28" height="10"/></g>' +
        '<rect class="heat-indicador" data-testid="paro-focus-indicator" display="none" x="0" y="0" width="1" height="1" fill="none"/>',
    );
  });
});

describe('textos de la cuadrícula', () => {
  it('lista de nombres: vacía, uno, dos y tres', () => {
    expect(heatNames([])).toBe('');
    expect(heatNames(['A'])).toBe('A');
    expect(heatNames(['A', 'B'])).toBe('A y B');
    expect(heatNames(['A', 'B', 'C'])).toBe('A, B y C');
  });
  it('aviso de la descarga fallida: un párrafo; sin fallo, nada', () => {
    expect(heatAvisos(JSON.stringify({ ultima_descarga: '2026-12-20', fallo: true }))).toBe('<div data-testid="notice-last-good"><p class="notice rel-aviso" data-testid="heatmap-aviso"><span data-testid="aviso-datos">Mostrando el último dato disponible del 20/12/2026: no se pudo actualizar desde el INE</span></p></div>');
    expect(heatAvisos(JSON.stringify({ ultima_descarga: '2026-12-20', fallo: false }))).toBe('');
  });
});
