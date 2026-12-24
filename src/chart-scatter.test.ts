import { describe, expect, it } from 'vitest';
import * as chart from './chart.js';
import { DISPERSION_FUNCTIONS, DISPERSION_SCRIPT, SISTEMA_FUNCTIONS } from './dispersion-view.js';
import { DISPERSION, RELACIONES_STYLE } from './relaciones-page.js';
import * as view from './relaciones-view.js';

describe('componente de dispersión del sistema de gráficos (src/chart.ts)', () => {
  it('la caja lleva el id pedido y la marca del gráfico de «Relaciones»', () => {
    expect(chart.scatterBox('caja')).toBe('<div class="rel-chart" id="caja" data-testid="relaciones-grafico"></div>');
  });
  it('la figura es la del sistema de gráficos (la marca del gráfico del IPC) con la caja y su pie dentro', () => {
    expect(chart.scatterFigure('caja', '<p>pie</p>')).toBe('<div class="rel-figure" data-testid="chart-figure"><div class="rel-chart" id="caja" data-testid="relaciones-grafico"></div><p>pie</p></div>');
  });
  it('la hoja del componente estiliza los puntos y los rótulos de los ejes con tokens', () => {
    expect(chart.SCATTER_STYLE).toBe(
      '.punto-disp{fill:var(--color-series-ipc);fill-opacity:.8;stroke:var(--color-bg);stroke-width:var(--border-width)}' +
        '.rel-axis-title{fill:var(--color-text);font-size:var(--font-size-axis);font-weight:700}',
    );
  });
  it('la página monta la caja y la hoja del componente', () => {
    expect(DISPERSION).toContain(chart.scatterFigure('rel-dispersion', '<p class="rel-disp-note" id="rel-dispersion-aviso" role="status">Cargando los datos de renta y paro…</p>'));
    expect(RELACIONES_STYLE).toContain(chart.SCATTER_STYLE);
  });
  it('el script y la vista usan las funciones del sistema de gráficos, no copias', () => {
    const delSistema = ['n1', 'decimal', 'niceStep', 'ticksIn', 'yTicks', 'tickText', 'eurosText', 'frame', 'isTerritorio', 'cruceDatos', 'puntoTitulo', 'escalas', 'ejesDispersion', 'puntosDispersion', 'dispersion'] as const;
    const publicadas = [...SISTEMA_FUNCTIONS, ...DISPERSION_FUNCTIONS];
    for (const n of delSistema) {
      expect(publicadas.filter((f) => f.name === n)).toEqual([chart[n]]);
      expect(view[n]).toBe(chart[n]);
    }
  });
});

describe('scripts con piezas importadas del sistema de gráficos', () => {
  it('fuenteDe escribe cada nombre importado como el nombre que tiene en el script', () => {
    const f = (): number => 0;
    f.toString = () => 'function g(){return (0,  __vite_ssr_import_12__.n1)(1) + (0,__vite_ssr_import_3__.frame)(2) + x.n1}';
    expect(view.fuenteDe(f)).toBe('function g(){return n1(1) + frame(2) + x.n1}');
    expect(view.fuenteDe(chart.n1)).toBe(String(chart.n1));
  });
  it('los scripts de la página no llevan nombres del transformador y llaman a las piezas por su nombre', () => {
    for (const s of [view.CLIENT_SCRIPT, DISPERSION_SCRIPT]) expect(s).not.toContain('__vite_ssr_import');
    // El texto exacto cambia si Stryker instrumenta la función; lo que importa es la llamada por su nombre, sin prefijo.
    expect(view.fuenteDe(view.chart)).toMatch(/[^.\w$]frame\(/);
    expect(view.fuenteDe(view.montarDispersion)).toMatch(/[^.\w$]cruceDatos\(/);
    for (const f of [view.chart, view.montarDispersion]) expect(view.fuenteDe(f)).not.toMatch(/\.(frame|cruceDatos)\)/);
  });
});
