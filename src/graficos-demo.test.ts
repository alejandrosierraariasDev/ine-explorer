// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXPLORADOR_SCRIPT } from './explorador-page.js';
import { chartBaseExp, fraseExp, pearsonExp, tablaDatosExp } from './explorador-view.js';
import { DEMO_NOMBRES, GRAFICOS_DEMO_HTML, GRAFICOS_DEMO_SCRIPT, graficoBarrasExp, montarDemo, vistaBarrasExp } from './graficos-demo.js';
import { montarVistas } from './explorador-vistas.js';

const CRUCE = { periodo: '2023', territorios: [
  { nombre: 'Madrid', valor_a: 30500.5, valor_b: 8.25 },
  { nombre: 'Aragón', valor_a: 25000, valor_b: 10 },
  { nombre: 'Murcia', valor_a: 18000, valor_b: 15 },
] };

afterEach(() => vi.unstubAllGlobals());

describe('gráfico de barras de ejemplo', () => {
  it('dibuja una barra por territorio, con A como altura y sus valores', () => {
    const svg = graficoBarrasExp([{ etiqueta: 'A<', a: 10, b: 3 }, { etiqueta: 'B', a: 5, b: 4 }], 'Paro', 'Renta');
    expect(svg).toContain('<rect class="exp-barra" data-testid="chart-point" data-label="A&lt;" data-a="10" data-b="3" x="80" y="40" width="256" height="260"/>');
    expect(svg).toContain('<rect class="exp-barra" data-testid="chart-point" data-label="B" data-a="5" data-b="4" x="340" y="170" width="256" height="130"/>');
    expect(svg).toContain('role="group"');
  });
  it('la vista usa la base del sistema, la conclusión y la tabla con A = paro y B = renta', () => {
    const v = vistaBarrasExp(CRUCE, 'Tasa de paro', 'Renta neta media');
    expect(v).toContain('data-chart-type="barras"');
    expect(v).toContain('<th scope="col">Tasa de paro</th><th scope="col">Renta neta media</th>');
    expect(v).toContain('<th scope="row">Madrid</th><td data-value="8.25">8,3</td><td data-value="30500.5">30500,5</td>');
    expect(v).toContain('data-testid="chart-conclusion"');
    expect(vistaBarrasExp({ periodo: '1', territorios: [{ nombre: 'a', valor_a: 1, valor_b: 1 }, { nombre: 'b', valor_a: 1, valor_b: 1 }] }, 'A', 'B')).not.toContain('chart-conclusion');
  });
  it('no define código de interacción propio: la trae del sistema compartido', () => {
    expect(GRAFICOS_DEMO_SCRIPT).toContain('function activarChart');
    expect(EXPLORADOR_SCRIPT).toContain('function activarChart');
    expect(readFileSync('src/graficos-demo.ts', 'utf8')).not.toMatch(/addEventListener|tabindex|aria-live/);
    expect(GRAFICOS_DEMO_HTML).toContain(`<script>${GRAFICOS_DEMO_SCRIPT}</script>`);
    expect(DEMO_NOMBRES).toEqual(['Tasa de paro', 'Renta neta media']);
  });
});

describe('montarDemo', () => {
  const respuestas = (ok: boolean) => (u: string): Promise<unknown> => {
    const cuerpo = u.endsWith('periodos.json') ? { periodos: ['2022', '2023'] } : CRUCE;
    return Promise.resolve({ ok, json: () => Promise.resolve(cuerpo) });
  };
  it('pide el último periodo bajo la ruta base y pinta las barras', async () => {
    const f = vi.fn(respuestas(true));
    vi.stubGlobal('fetch', f);
    const salida = { innerHTML: '' };
    await montarDemo(salida, '/sub/', 'Tasa de paro', 'Renta neta media');
    expect(f.mock.calls.map((c) => c[0])).toEqual(['/sub/data/cruce/renta-neta-media-persona/tasa-paro/periodos.json', '/sub/data/cruce/renta-neta-media-persona/tasa-paro/2023.json']);
    expect(salida.innerHTML).toContain('data-chart-type="barras"');
  });
  it('si falla la carga, avisa', async () => {
    vi.stubGlobal('fetch', vi.fn(respuestas(false)));
    const salida = { innerHTML: '' };
    await montarDemo(salida, '', 'A', 'B');
    expect(salida.innerHTML).toContain('No se han podido cargar los datos del cruce.');
  });
});

describe('atajos de vista', () => {
  it('cada botón pone su par en los selectores y avisa del cambio', () => {
    document.body.innerHTML = '<select id="exp-a"><option value="x">x</option><option value="y">y</option></select><select id="exp-b"><option value="x">x</option><option value="y">y</option></select><button class="exp-vista" data-a="y" data-b="x"></button>';
    const a = document.getElementById('exp-a') as HTMLSelectElement;
    const cambios: string[] = [];
    a.addEventListener('change', () => cambios.push(`${a.value}/${(document.getElementById('exp-b') as HTMLSelectElement).value}`));
    montarVistas(document);
    (document.querySelector('.exp-vista') as HTMLElement).click();
    expect(cambios).toEqual(['y/x']);
  });
  it('sin selectores no hace nada', () => {
    document.body.innerHTML = '<button class="exp-vista" data-a="y" data-b="x"></button>';
    montarVistas(document);
    expect(() => (document.querySelector('.exp-vista') as HTMLElement).click()).not.toThrow();
  });
});


describe('gráfico de barras de ejemplo: salida exacta', () => {
  const EJE = '<line class="exp-eje" x1="60" y1="300" x2="620" y2="300"/><line class="exp-eje" x1="60" y1="20" x2="60" y2="300"/>';
  it('el SVG son los ejes y las barras seguidas, sin nada entre ellas', () => {
    const svg = graficoBarrasExp([{ etiqueta: 'A', a: 10, b: 3 }, { etiqueta: 'B', a: 5, b: 4 }], 'Paro', 'Renta');
    expect(svg).toBe(
      `<svg class="exp-svg" data-testid="explorador-grafico" viewBox="0 0 640 360" role="group" aria-label="Barras por territorio: Paro (Renta en el cuadro de valores)">${EJE}` +
        '<rect class="exp-barra" data-testid="chart-point" data-label="A" data-a="10" data-b="3" x="80" y="40" width="256" height="260"/>' +
        '<rect class="exp-barra" data-testid="chart-point" data-label="B" data-a="5" data-b="4" x="340" y="170" width="256" height="130"/></svg>',
    );
  });
  it('la vista es la base del sistema con su título, la conclusión y la tabla por territorio', () => {
    const filas = CRUCE.territorios.map((t) => ({ etiqueta: t.nombre, a: t.valor_b, b: t.valor_a }));
    const r = pearsonExp(filas.map((f) => f.a), filas.map((f) => f.b));
    const esperado = chartBaseExp('barras', 'Barras por territorio: Paro', graficoBarrasExp(filas, 'Paro', 'Renta'), fraseExp(r, 'Paro', 'Renta'), tablaDatosExp('Territorio', filas, 'Paro', 'Renta'));
    expect(vistaBarrasExp(CRUCE, 'Paro', 'Renta')).toBe(esperado);
    expect(esperado).toContain('aria-label="Barras por territorio: Paro"><figcaption class="exp-titulo-grafico" data-testid="chart-title">Barras por territorio: Paro</figcaption><div');
    expect(esperado).toContain('>Territorio</th>');
  });
  it('la página arranca la interacción y pinta, con la hoja de las barras', () => {
    expect(GRAFICOS_DEMO_SCRIPT).toContain("var s=document.getElementById('demo-salida');activarChart(s);montarDemo(s,location.pathname.replace(");
    expect(GRAFICOS_DEMO_HTML).toContain('<style>.exp-barra{fill:var(--color-series-ipc);fill-opacity:.8}</style></head>');
  });
});
