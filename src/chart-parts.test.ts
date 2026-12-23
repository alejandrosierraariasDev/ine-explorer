import { describe, expect, it } from 'vitest';
import { chart, ejeX, ejeY, etiquetaY, leyenda } from './relaciones-view.js';

describe('piezas comunes del sistema de gráficos', () => {
  it('el eje X es un grupo marcado con una etiqueta centrada por marca', () => {
    expect(ejeX([{ x: 10.25, y: 300, texto: '2025' }, { x: 20, y: 300.04, texto: 'T2 2025' }])).toBe(
      '<g data-testid="chart-axis-x"><text class="rel-axis rel-axis-x" x="10.3" y="300">2025</text><text class="rel-axis rel-axis-x" x="20" y="300">T2 2025</text></g>',
    );
    expect(ejeX([], 'otro-x')).toBe('<g data-testid="otro-x"></g>');
  });
  it('el eje Y agrupa sus filas; cada etiqueta va alineada a su posición', () => {
    expect(etiquetaY(40, 12.345, '5 %')).toBe('<text class="rel-axis rel-axis-y" x="40" y="12.3">5 %</text>');
    expect(ejeY('<line/>')).toBe('<g data-testid="chart-axis-y"><line/></g>');
    expect(ejeY('', 'otro-y')).toBe('<g data-testid="otro-y"></g>');
  });
  it('la leyenda es un grupo marcado con su contenido', () => {
    expect(leyenda('<text>IPC</text>')).toBe('<g data-testid="chart-legend"><text>IPC</text></g>');
    expect(leyenda('', 'otra-leyenda')).toBe('<g data-testid="otra-leyenda"></g>');
  });
  it('el gráfico de líneas del IPC se compone con ellas', () => {
    const svg = chart([{ periodo: '2025-01', valor: 2 }, { periodo: '2026-01', valor: 3 }], 640);
    expect(svg).toContain('<g data-testid="ipc-chart-axis-y"><g data-testid="chart-axis-y"><line class="rel-zero"');
    expect(svg).toContain('<g data-testid="ipc-chart-axis-x"><g data-testid="chart-axis-x"><text class="rel-axis rel-axis-x" x="48" y="306">2025</text>');
    expect(svg).toContain('<g data-testid="ipc-chart-legend"><g data-testid="chart-legend"><text class="rel-end" data-testid="ipc-chart-label" x="562" ');
  });
});
