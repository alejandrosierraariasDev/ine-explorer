// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { EXPLORADOR_ORDEN, INDICADORES } from './explorador-page.js';
import {
  avisoExp,
  pocosDatosExp,
  chartBaseExp,
  enFraseExp,
  fraseExp,
  graficoLineasExp,
  leyendaLineasExp,
  lineaExp,
  propuestaLineasExp,
  tablaLineasExp,
  fuentesHtmlExp,
  textoRExp,
  vistaLineasExp,
  type FilaLineasExp,
} from './explorador-view.js';

const TRES: FilaLineasExp[] = [
  { periodo: '2024', a: 1, b: 10 },
  { periodo: '2025', a: 2, b: 30 },
  { periodo: '2026', a: 4, b: 20 },
];

describe('textos de r y frase', () => {
  it('r = 0 se escribe sin signo y un r negativo con el signo menos', () => {
    expect(textoRExp(0)).toBe('r = 0,00');
    expect(textoRExp(-0.456)).toBe('r = \u22120,46');
    expect(textoRExp(0.456)).toBe('r = 0,46');
  });
  it('r = 0 no es positiva; un r positivo sí', () => {
    expect(fraseExp(0, 'Paro', 'Renta')).toBe('Relación negativa débil (r = 0,00): a más paro suele corresponder menos renta. Correlación no es causalidad.');
    expect(fraseExp(0.82, 'IPC', 'Ocupados totales')).toBe('Relación positiva fuerte (r = 0,82): a más IPC suele corresponder más ocupados totales. Correlación no es causalidad.');
    expect(fraseExp(-0.5, 'Tasa de paro', 'Renta neta media')).toBe('Relación negativa moderada (r = \u22120,50): a más tasa de paro suele corresponder menos renta neta media. Correlación no es causalidad.');
  });
  it('en mitad de frase solo baja la inicial de una palabra con minúsculas detrás', () => {
    expect(enFraseExp('IPC General')).toBe('IPC General');
    expect(enFraseExp('Tasa de paro')).toBe('tasa de paro');
    expect(enFraseExp('tasa')).toBe('tasa');
    expect(enFraseExp('Ñu')).toBe('ñu');
    expect(enFraseExp('A')).toBe('A');
  });
});

describe('componente base: salida exacta', () => {
  it('sin conclusión', () => {
    expect(chartBaseExp('lineas', 'E', '<svg/>', '', '<ul/>')).toBe('<figure class="exp-chart" data-testid="chart-block" data-chart-base="exp-chart-base" data-chart-type="lineas" aria-label="E"><figcaption class="exp-titulo-grafico" data-testid="chart-title">E</figcaption><div class="exp-grafico" data-testid="chart-plot"><div class="exp-caja" data-testid="explorador-grafico-lineas"><svg/></div></div><ul/></figure>');
  });
  it('con conclusión, escapada', () => {
    expect(chartBaseExp('dispersion', 'A&B', '<svg/>', 'x<y', '')).toBe('<figure class="exp-chart" data-testid="chart-block" data-chart-base="exp-chart-base" data-chart-type="dispersion" aria-label="A&amp;B"><figcaption class="exp-titulo-grafico" data-testid="chart-title">A&amp;B</figcaption><div class="exp-grafico" data-testid="chart-plot"><div class="exp-caja" data-testid="explorador-grafico-dispersion"><svg/></div></div><div data-testid="explorador-r-frase"><p class="exp-frase" data-testid="chart-conclusion"><span data-testid="frase-relacion">x&lt;y</span></p></div></figure>');
  });
  it('aviso y propuesta exactos', () => {
    expect(avisoExp('Hola')).toBe('<p class="exp-aviso" data-testid="explorador-aviso" role="status">Hola</p>');
    expect(propuestaLineasExp(3, '2024', '2026')).toBe('<p class="exp-propuesta" data-testid="chart-proposal">Proponemos líneas comparadas en el tiempo: una línea por indicador sobre los 3 periodos en común, de 2024 a 2026.</p>');
  });
});

describe('líneas: trazos exactos', () => {
  it('serie 0 con tres valores', () => {
    const c = (x: number, y: number): string => `<circle class="exp-marca-linea exp-serie-0" cx="${x}" cy="${y}" r="4"/>`;
    expect(lineaExp([1, 2, 3], 0)).toBe(`<path class="exp-linea exp-serie-0" data-testid="chart-series-line" pathLength="1" fill="none" d="M80 280 L320 155 L560 30"/>${c(80, 280)}${c(320, 155)}${c(560, 30)}`);
  });
  it('serie 1 con tres valores', () => {
    const c = (x: number, y: number): string => `<circle class="exp-marca-linea exp-serie-1" cx="${x}" cy="${y}" r="6"/>`;
    expect(lineaExp([3, 2, 1], 1)).toBe(`<path class="exp-linea exp-serie-1" data-testid="chart-series-line" pathLength="1" fill="none" d="M80 30 L320 155 L560 280"/>${c(80, 30)}${c(320, 155)}${c(560, 280)}`);
  });
  it('eje de periodos: una marca por periodo en su sitio', () => {
    const g = graficoLineasExp(TRES, 'IPC', 'Ocupados');
    const m = (x: number, p: string): string => `<text class="exp-marca" x="${x}" y="318" text-anchor="middle">${p}</text>`;
    expect(g).toContain(`<g class="exp-eje-x" data-testid="chart-axis-x"><line class="exp-eje" x1="60" y1="300" x2="620" y2="300"/>${m(80, '2024')}${m(320, '2025')}${m(560, '2026')}</g>`);
    expect(g).toContain(`</g>${lineaExp([1, 2, 4], 0, TRES)}${lineaExp([10, 30, 20], 1)}</svg>`);
    expect(g).not.toContain('Stryker');
  });
});

describe('líneas: leyenda y tabla exactas', () => {
  it('leyenda', () => {
    expect(leyendaLineasExp('IPC', 'Ocupados')).toBe('<ul class="exp-leyenda" aria-label="Leyenda"><li class="exp-leyenda-item exp-leyenda-0" data-testid="chart-legend-item">IPC</li><li class="exp-leyenda-item exp-leyenda-1" data-testid="chart-legend-item">Ocupados</li></ul>');
  });
  it('tabla con dos filas', () => {
    const t = tablaLineasExp(TRES.slice(0, 2), 'IPC', 'Ocupados');
    expect(t).toBe(
      '<div class="exp-tabla" data-testid="chart-data-table" role="region" aria-label="Datos del gráfico" tabindex="0"><table data-testid="explorador-tabla"><caption>Valores por periodo</caption><thead><tr><th scope="col">Periodo</th><th scope="col">IPC</th><th scope="col">Ocupados</th></tr></thead><tbody>' +
        '<tr><th scope="row">2024</th><td data-value="1">1</td><td data-value="10">10</td></tr><tr><th scope="row">2025</th><td data-value="2">2</td><td data-value="30">30</td></tr></tbody></table></div>',
    );
  });
});

describe('vista de líneas: avisos y etiqueta', () => {
  const AVISO = pocosDatosExp();
  it('con dos periodos, el aviso exacto', () => {
    expect(vistaLineasExp(TRES.slice(0, 2), 'A', 'B')).toBe(AVISO);
  });
  it('con tres periodos pero sin variación, el aviso exacto', () => {
    expect(vistaLineasExp(TRES.map((f) => ({ ...f, a: 7 })), 'A', 'B')).toBe(AVISO);
  });
  it('con tres periodos válidos, propuesta, figura con su nombre y conclusión', () => {
    const v = vistaLineasExp(TRES, 'IPC', 'Ocupados');
    expect(v.startsWith(propuestaLineasExp(3, '2024', '2026'))).toBe(true);
    expect(v).toContain('data-chart-type="lineas" aria-label="Líneas comparadas en el tiempo: IPC y Ocupados">');
    expect(v).toContain(`${leyendaLineasExp('IPC', 'Ocupados')}${fuentesHtmlExp(['IPC', 'Ocupados'], ['', ''])}${tablaLineasExp(TRES, 'IPC', 'Ocupados')}</figure>`);
    expect(v).toContain('data-testid="chart-conclusion"><span data-testid="frase-relacion">Relación positiva moderada (<span data-testid="valor-r">r = 0,33</span>): a más IPC suele corresponder más ocupados. Correlación no es causalidad.</span></p>');
  });
  it('los nombres del Explorador son los visibles', () => {
    expect(Object.fromEntries(INDICADORES)['ocupados-total']).toBe('Ocupados totales');
    expect(EXPLORADOR_ORDEN).toEqual(['renta-neta-media-persona', 'tasa-paro', 'ipc', 'ocupados-total', 'ocupados-sector', 'poblacion']);
  });
});
