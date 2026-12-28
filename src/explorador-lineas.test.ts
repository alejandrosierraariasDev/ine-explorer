// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { EXPLORADOR_RUTAS, INDICADORES } from './explorador-page.js';
import {
  chartBaseExp,
  filaLineasExp,
  graficoLineasExp,
  leyendaLineasExp,
  lineaExp,
  montarExp,
  parejaLineasExp,
  pearsonExp,
  fraseExp,
  pintarLineasExp,
  propuestaLineasExp,
  tablaLineasExp,
  vistaLineasExp,
  type ElementoExp,
  type FilaLineasExp,
} from './explorador-view.js';

const FILAS: FilaLineasExp[] = [
  { periodo: '2024', a: 2.78, b: 22641.4 },
  { periodo: '2025', a: 2.68, b: 22911.8 },
  { periodo: '2026', a: 3.57, b: 23148.4 },
];

const montar = (html: string): HTMLElement => {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d;
};

describe('gráfico de líneas: base común', () => {
  it('la envoltura lleva tipo, base, nombre accesible y la conclusión', () => {
    const f = montar(chartBaseExp('lineas', 'Nombre "x"', '<svg></svg>', 'Frase.', '<p>detalle</p>')).querySelector('figure') as HTMLElement;
    expect(f.getAttribute('data-testid')).toBe('chart-block');
    expect(f.getAttribute('data-chart-type')).toBe('lineas');
    expect(f.getAttribute('data-chart-base')).toBe('exp-chart-base');
    expect(f.getAttribute('aria-label')).toBe('Nombre "x"');
    expect(f.querySelector('[data-testid="chart-conclusion"]')?.textContent).toBe('Frase.');
    expect(f.lastElementChild?.textContent).toBe('detalle');
  });
  it('sin conclusión no pinta el párrafo', () => {
    expect(chartBaseExp('dispersion', 'n', '', '', '')).not.toContain('chart-conclusion');
  });
});

describe('gráfico de líneas: dibujo', () => {
  it('dos líneas, un eje de periodos, leyenda y tabla', () => {
    const v = montar(vistaLineasExp(FILAS, 'IPC', 'Ocupados totales'));
    expect(v.querySelector('[data-testid="chart-proposal"]')?.textContent).toBe('Proponemos líneas comparadas en el tiempo: una línea por indicador sobre los 3 periodos en común, de 2024 a 2026.');
    expect(v.querySelectorAll('[data-testid="chart-series-line"]')).toHaveLength(2);
    expect(v.querySelectorAll('[data-testid="chart-axis-x"]')).toHaveLength(1);
    expect(Array.from(v.querySelectorAll('[data-testid="chart-axis-x"] text'), (t) => t.textContent)).toEqual(['2024', '2025', '2026']);
    expect(Array.from(v.querySelectorAll('[data-testid="chart-legend-item"]'), (t) => t.textContent)).toEqual(['IPC', 'Ocupados totales']);
    expect(v.querySelectorAll('[data-testid="chart-conclusion"]')).toHaveLength(1);
    expect(v.querySelectorAll('[data-testid="chart-block"]')).toHaveLength(1);
  });
  it('la conclusión es la frase llana de r con los pares comunes', () => {
    const r = pearsonExp(FILAS.map((f) => f.a), FILAS.map((f) => f.b));
    const v = montar(vistaLineasExp(FILAS, 'IPC', 'Ocupados totales'));
    expect(v.querySelector('[data-testid="chart-conclusion"]')?.textContent).toBe(fraseExp(r, 'IPC', 'Ocupados totales'));
    expect(v.querySelector('[data-testid="chart-conclusion"]')?.textContent).toMatch(/^Relación (positiva|negativa) (débil|moderada|fuerte) \(r = −?\d,\d\d\): .*\. Correlación no es causalidad\.$/);
  });
  it('la tabla lleva una fila por periodo con data-value sin redondear', () => {
    const t = montar(tablaLineasExp(FILAS, 'IPC', 'Ocupados totales'));
    const filas = Array.from(t.querySelectorAll('tbody tr'));
    expect(filas).toHaveLength(3);
    expect(Array.from(filas[0]?.children ?? [], (c) => c.textContent)).toEqual(['2024', '2,8', '22641,4']);
    expect(Array.from(filas[2]?.querySelectorAll('td') ?? [], (c) => c.getAttribute('data-value'))).toEqual(['3.57', '23148.4']);
  });
  it('cada serie va a su escala: mínimo abajo, máximo arriba', () => {
    expect(lineaExp([1, 2, 3], 0)).toContain('d="M80 280 L320 155 L560 30"');
    expect(lineaExp([5, 5, 9], 1)).toContain('d="M80 280 L320 280 L560 30"');
    expect(lineaExp([1, 2], 0)).toContain('r="4"');
    expect(lineaExp([1, 2], 1)).toContain('r="6"');
    expect(lineaExp([1, 2], 1)).toContain('pathLength="1"');
  });
  it('el gráfico y la leyenda escapan los nombres', () => {
    expect(graficoLineasExp(FILAS, 'A<b', 'C&D')).toContain('aria-label="Líneas comparadas en el tiempo: A&lt;b y C&amp;D, cada una a su escala"');
    expect(leyendaLineasExp('A<b', 'C')).toContain('A&lt;b</li>');
    expect(propuestaLineasExp(2, '<', '>')).toContain('de &lt; a &gt;');
  });
  it('con menos de 3 periodos o sin variación, avisa', () => {
    expect(vistaLineasExp(FILAS.slice(0, 2), 'a', 'b')).toContain('explorador-aviso');
    expect(vistaLineasExp(FILAS.map((f) => ({ ...f, a: 1 })), 'a', 'b')).toContain('explorador-aviso');
    expect(vistaLineasExp(FILAS, 'a', 'b')).not.toContain('explorador-aviso');
  });
});

describe('gráfico de líneas: datos', () => {
  const RUTAS = EXPLORADOR_RUTAS;
  it('reconoce el par en los dos sentidos', () => {
    expect(parejaLineasExp('ipc', 'ocupados-total', RUTAS)).toBe('directo');
    expect(parejaLineasExp('ocupados-total', 'ipc', RUTAS)).toBe('invertido');
    expect(parejaLineasExp('ipc', 'tasa-paro', RUTAS)).toBeNull();
    expect(parejaLineasExp('tasa-paro', 'ipc', RUTAS)).toBeNull();
  });
  it('toma el territorio España (o el primero) y respeta el sentido', () => {
    const c = { periodo: '2024', territorios: [{ nombre: 'Otro', valor_a: 1, valor_b: 2 }, { nombre: 'España', valor_a: 3, valor_b: 4 }] };
    expect(filaLineasExp(c, false)).toEqual({ periodo: '2024', a: 3, b: 4 });
    expect(filaLineasExp(c, true)).toEqual({ periodo: '2024', a: 4, b: 3 });
    expect(filaLineasExp({ periodo: '2025', territorios: [{ nombre: 'Otro', valor_a: 1, valor_b: 2 }] }, false)).toEqual({ periodo: '2025', a: 1, b: 2 });
    expect(filaLineasExp({ periodo: '2026', territorios: [{ nombre: 'España', valor_a: 5, valor_b: 6 }, { nombre: 'Otro', valor_a: 7, valor_b: 8 }] }, false)).toEqual({ periodo: '2026', a: 5, b: 6 });
    expect(() => filaLineasExp({ periodo: '2027', territorios: [] }, false)).toThrow(new Error('cruce sin territorios'));
  });
  it('pinta la última petición vigente y avisa si falla', async () => {
    const salida: ElementoExp = { value: '', innerHTML: '', addEventListener: () => undefined };
    const cargar = (ruta: string): Promise<unknown> =>
      Promise.resolve(ruta.endsWith('periodos.json') ? { periodos: ['2024', '2025', '2026'] } : { periodo: ruta.slice(-9, -5), territorios: [{ nombre: 'España', valor_a: Number(ruta.slice(-7, -5)), valor_b: Number(ruta.slice(-6, -5)) ** 2 }] });
    await pintarLineasExp(salida, cargar, RUTAS, { modo: 'directo', nombreA: 'IPC', nombreB: 'Ocupados totales', vigente: () => false });
    expect(salida.innerHTML).toBe('');
    await pintarLineasExp(salida, cargar, RUTAS, { modo: 'directo', nombreA: 'IPC', nombreB: 'Ocupados totales', vigente: () => true });
    expect(salida.innerHTML).toContain('data-chart-type="lineas"');
    await pintarLineasExp(salida, () => Promise.reject(new Error('x')), RUTAS, { modo: 'directo', nombreA: 'a', nombreB: 'b', vigente: () => false });
    expect(salida.innerHTML).toContain('data-chart-type="lineas"');
    await pintarLineasExp(salida, () => Promise.reject(new Error('x')), RUTAS, { modo: 'directo', nombreA: 'a', nombreB: 'b', vigente: () => true });
    expect(salida.innerHTML).toContain('No se han podido cargar los datos del cruce.');
  });
});

describe('Explorador: de las líneas a la dispersión', () => {
  const cargar = (ruta: string): Promise<unknown> => {
    if (ruta.includes('/ipc/')) return Promise.resolve(ruta.endsWith('periodos.json') ? { periodos: ['2024', '2025', '2026'] } : { periodo: ruta.slice(-9, -5), territorios: [{ nombre: 'España', valor_a: Number(ruta.slice(-6, -5)), valor_b: Number(ruta.slice(-6, -5)) * 10 + 1 }] });
    return Promise.resolve(ruta.endsWith('periodos.json') ? { periodos: ['2023'] } : { periodo: '2023', territorios: [1, 2, 3, 4].map((i) => ({ nombre: `T${i}`, valor_a: i * 1000, valor_b: i })) });
  };
  it('elegir IPC y ocupados dibuja 2 líneas; volver a paro y renta, la dispersión sin restos', async () => {
    const [ea, eb, salida] = [{ value: 'ipc', innerHTML: '' } as ElementoExp, { value: 'ocupados-total', innerHTML: '' } as ElementoExp, { value: '', innerHTML: '' } as ElementoExp];
    const oyentes: Array<() => void> = [];
    for (const e of [ea, eb]) e.addEventListener = (_t, fn) => { oyentes.push(fn); };
    const ids: Record<string, ElementoExp> = { 'exp-a': ea, 'exp-b': eb, 'exp-salida': salida };
    montarExp({ getElementById: (id) => ids[id] ?? null }, cargar, EXPLORADOR_RUTAS, Object.fromEntries(INDICADORES));
    await new Promise((r) => setTimeout(r, 0));
    expect(salida.innerHTML).toContain('líneas comparadas en el tiempo');
    expect(salida.innerHTML.match(/chart-series-line/g)).toHaveLength(2);
    ea.value = 'tasa-paro';
    eb.value = 'renta-neta-media-persona';
    oyentes.forEach((f) => f());
    await new Promise((r) => setTimeout(r, 0));
    expect(salida.innerHTML).toContain('data-chart-type="dispersion"');
    expect(salida.innerHTML).not.toContain('chart-series-line');
    expect(salida.innerHTML).not.toContain('líneas comparadas');
  });
});
