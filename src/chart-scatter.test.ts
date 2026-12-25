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
    expect(chart.scatterFigure('caja', '<p>pie</p>')).toBe('<div class="rel-figure" id="caja-figura" data-testid="chart-figure"><div class="rel-chart" id="caja" data-testid="relaciones-grafico"></div><div class="rel-disp-tip" id="caja-tip" data-testid="chart-tooltip" role="status" hidden></div><p>pie</p></div>');
  });
  it('la hoja del componente estiliza los puntos y los rótulos de los ejes con tokens', () => {
    expect(chart.SCATTER_STYLE).toBe(
      '.punto-disp{fill:var(--color-series-ipc);fill-opacity:.8;stroke:var(--color-bg);stroke-width:var(--border-width)}' +
        '.hay-activo .punto-disp{fill:var(--color-series-wages);fill-opacity:1}.hay-activo .punto-activo{fill:var(--color-text);stroke:var(--color-accent);stroke-width:calc(var(--border-width) * 2)}' +
        '[data-testid="scatter-point"]{cursor:pointer;outline:none}[data-testid="scatter-point"]:focus-visible .punto-disp{outline:var(--space-1) solid var(--color-accent);outline-offset:var(--space-1)}' +
        '[data-testid="scatter-point"][aria-pressed="true"] .punto-disp{fill:var(--color-text);stroke:var(--color-accent);stroke-width:calc(var(--border-width) * 2)}' +
        '.rel-disp-sel{margin:var(--space-0);font-variant-numeric:tabular-nums;color:var(--color-text)}.rel-disp-sel dt{font-weight:700}' +
        '.rel-figure{position:relative}.rel-disp-tip{position:absolute;z-index:1;pointer-events:none;width:max-content;max-width:100%;background:var(--color-text);color:var(--color-bg);font-variant-numeric:tabular-nums;font-weight:700;border-radius:var(--radius-md);padding-block:var(--space-1);padding-inline:var(--space-2)}.rel-disp-tip[hidden]{display:none}' +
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

describe('dispersión con un paro negativo: salida exacta del componente', () => {
  const d: chart.CruceDatos = {
    periodo: '2022',
    territorios: [
      { codigo: 'a', nombre: 'A', valor_a: 10000, valor_b: -2 },
      { codigo: 'b', nombre: 'B', valor_a: 15000, valor_b: 8.25 },
      { codigo: 'c', nombre: 'C', valor_a: 21000, valor_b: 12 },
    ],
  };
  it('el eje Y va del menor al mayor valor de sus marcas y cada pieza va seguida, sin separadores', () => {
    expect(chart.dispersion(d, 700)).toBe(
      '<svg class="rel-svg" viewBox="0 0 700 350" width="700" height="350" data-periodo="2022" data-testid="scatter-renta-paro" role="graphics-document" aria-roledescription="gráfico de dispersión" aria-label="Renta neta media por persona y tasa de paro por comunidad autónoma, 2022"><line class="rel-grid" x1="72" x2="676" y1="290" y2="290"/><text class="rel-axis rel-axis-y" x="64" y="290">-5 %</text><line class="rel-zero" x1="72" x2="676" y1="221.5" y2="221.5"/><text class="rel-axis rel-axis-y" x="64" y="221.5">0 %</text><line class="rel-grid" x1="72" x2="676" y1="153" y2="153"/><text class="rel-axis rel-axis-y" x="64" y="153">5 %</text><line class="rel-grid" x1="72" x2="676" y1="84.5" y2="84.5"/><text class="rel-axis rel-axis-y" x="64" y="84.5">10 %</text><line class="rel-grid" x1="72" x2="676" y1="16" y2="16"/><text class="rel-axis rel-axis-y" x="64" y="16">15 %</text><text class="rel-axis rel-axis-x" x="72" y="308">10 000 €</text><text class="rel-axis rel-axis-x" x="273.3" y="308">15 000 €</text><text class="rel-axis rel-axis-x" x="474.7" y="308">20 000 €</text><text class="rel-axis rel-axis-x" x="676" y="308">25 000 €</text><text class="rel-axis-title" data-testid="relaciones-eje-x" x="374" y="344" text-anchor="middle"><tspan data-testid="scatter-axis-x-label">Renta neta media por persona (€)</tspan></text><text class="rel-axis-title" data-testid="relaciones-eje-y" x="-153" y="14" text-anchor="middle" transform="rotate(-90)"><tspan data-testid="scatter-axis-y-label">Tasa de paro (%)</tspan></text><defs><clipPath id="scatter-clip-a"><polygon points="60,236.9 84,236.9 84,260.9 60,260.9"/></clipPath><clipPath id="scatter-clip-b"><polygon points="261.3,96.5 285.3,96.5 285.3,120.5 261.3,120.5"/></clipPath><clipPath id="scatter-clip-c"><polygon points="502.9,45.1 526.9,45.1 526.9,69.1 502.9,69.1"/></clipPath></defs><g data-testid="scatter-chart" role="group" aria-label="Territorios"><g data-testid="dispersion-point" data-territorio="A" data-renta="10000" data-paro="-2"><g data-testid="scatter-point" tabindex="0" role="button" aria-pressed="false" aria-label="A" data-codigo="a" data-renta="10000" data-paro="-2" data-territorio="A"><circle class="punto-zona" cx="72" cy="248.9" r="12" fill="transparent" clip-path="url(#scatter-clip-a)"></circle><circle data-testid="scatter-point-a" class="punto punto-disp" tabindex="-1" cx="72" cy="248.9" r="6" clip-path="url(#scatter-clip-a)" data-codigo="a" data-renta="10000" data-paro="-2" data-territorio="A" data-anio="2022" role="graphics-symbol" aria-label="A"></circle></g></g><g data-testid="dispersion-point" data-territorio="B" data-renta="15000" data-paro="8.25"><g data-testid="scatter-point" tabindex="0" role="button" aria-pressed="false" aria-label="B" data-codigo="b" data-renta="15000" data-paro="8.25" data-territorio="B"><circle class="punto-zona" cx="273.3" cy="108.5" r="12" fill="transparent" clip-path="url(#scatter-clip-b)"></circle><circle data-testid="scatter-point-b" class="punto punto-disp" tabindex="-1" cx="273.3" cy="108.5" r="6" clip-path="url(#scatter-clip-b)" data-codigo="b" data-renta="15000" data-paro="8.25" data-territorio="B" data-anio="2022" role="graphics-symbol" aria-label="B"></circle></g></g><g data-testid="dispersion-point" data-territorio="C" data-renta="21000" data-paro="12"><g data-testid="scatter-point" tabindex="0" role="button" aria-pressed="false" aria-label="C" data-codigo="c" data-renta="21000" data-paro="12" data-territorio="C"><circle class="punto-zona" cx="514.9" cy="57.1" r="12" fill="transparent" clip-path="url(#scatter-clip-c)"></circle><circle data-testid="scatter-point-c" class="punto punto-disp" tabindex="-1" cx="514.9" cy="57.1" r="6" clip-path="url(#scatter-clip-c)" data-codigo="c" data-renta="21000" data-paro="12" data-territorio="C" data-anio="2022" role="graphics-symbol" aria-label="C"></circle></g></g></g></svg>',
    );
  });
  it('las escalas llevan los extremos de las marcas a los bordes del área de dibujo', () => {
    const e = chart.escalas(d, 700);
    expect([e.x(10000), e.x(25000), e.y(15), e.y(-5)]).toEqual([72, 676, 16, 290]);
  });
  it('isTerritorio no acepta lo que no es un objeto aunque tenga los campos', () => {
    const f = Object.assign(() => 0, { codigo: 'a', nombre: 'A', valor_a: 1, valor_b: 2 });
    expect(chart.isTerritorio(f)).toBe(false);
    expect(chart.isTerritorio(null)).toBe(false);
    expect(chart.isTerritorio({ codigo: 'a', nombre: 'A', valor_a: 1, valor_b: 2 })).toBe(true);
  });
});
