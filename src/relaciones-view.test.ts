import { HISTORIAL_SNIPPET } from './historial.js';
import { REGISTRO_SNIPPET } from './offline.js';
import { describe, expect, it, vi } from 'vitest';
import { SERIE_PATH } from './serie.js';
import {
  CLIENT_FUNCTIONS,
  CLIENT_SCRIPT,
  avisos,
  avisosHtml,
  cambioText,
  datosHtml,
  dmy,
  monthDe,
  chart,
  datoTexto,
  conclusion,
  decimal,
  frame,
  isPunto,
  monthLabel,
  mount,
  n1,
  niceStep,
  peak,
  pointLabel,
  puntos,
  avisosMarcados,
  marcasHtml,
  leerEstado,
  scriptOf,
  LOADER,
  signed,
  tableRows,
  tramo,
  opcionesHtml,
  conectarTramo,
  tickText,
  toggle,
  xLabels,
  xText,
  yTicks,
  type Nodo,
  type Punto,
} from './relaciones-view.js';

const P = (periodo: string, valor: number): Punto => ({ periodo, valor });
const THREE = [P('2026-08', 2.7), P('2026-09', -0.4), P('2026-10', 3.1)];
const months = (n: number, from = 2018): Punto[] =>
  Array.from({ length: n }, (_, i) => P(`${from + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, (i % 7) - 2));

describe('textos', () => {
  it('nombra cada mes en español con su año', () => {
    expect(monthLabel('2026-01')).toBe('enero 2026');
    expect(monthLabel('2025-10')).toBe('octubre 2025');
    expect(monthLabel('2024-12')).toBe('diciembre 2024');
  });
  it('da una cifra decimal con coma, sin «-0,0»', () => {
    expect(decimal(3.14)).toBe('3,1');
    expect(decimal(3.15)).toBe('3,2');
    expect(decimal(-0.04)).toBe('0,0');
    expect(decimal(-2)).toBe('-2,0');
    expect(decimal(10)).toBe('10,0');
  });
  it('lleva signo, una cifra decimal y %', () => {
    expect(signed(3.1)).toBe('+3,1 %');
    expect(signed(-0.4)).toBe('-0,4 %');
    expect(signed(0)).toBe('+0,0 %');
    expect(pointLabel(P('2026-11', 4))).toBe('noviembre 2026: +4,0 %');
    const all = Array.from({ length: 12 }, (_, i) => monthLabel(`2026-${String(i + 1).padStart(2, '0')}`).split(' ')[0]);
    expect(all).toEqual(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']);
  });
  it('la frase de conclusión cita el último valor y su mes', () => {
    expect(conclusion(THREE)).toBe('En octubre 2026, la variación anual del IPC general de España fue de +3,1 %.');
  });
  it('las marcas del eje Y llevan coma y %', () => {
    expect(tickText(-2.5)).toBe('-2,5 %');
    expect(tickText(10)).toBe('10 %');
    expect(tickText(0.05)).toBe('0,05 %');
  });
  it('las coordenadas llevan un decimal como mucho', () => {
    expect(n1(12.345)).toBe('12.3');
    expect(n1(12)).toBe('12');
  });
  it('las etiquetas del eje X dan el año en enero y el mes abreviado en otro caso', () => {
    expect(xText('2026-01')).toBe('2026');
    expect(xText('2026-10')).toBe('oct 2026');
  });
});

describe('lectura del fichero propio', () => {
  it('acepta solo registros con periodo AAAA-MM y valor numérico', () => {
    expect(isPunto({ periodo: '2026-10', valor: 3.1 })).toBe(true);
    expect(isPunto({ periodo: '2026-1', valor: 3.1 })).toBe(false);
    expect(isPunto({ periodo: '2026-13', valor: 3.1 })).toBe(false);
    expect(isPunto({ periodo: '2026-00', valor: 3.1 })).toBe(false);
    expect(isPunto({ periodo: 'x2026-10', valor: 3.1 })).toBe(false);
    expect(isPunto({ periodo: '2026-10x', valor: 3.1 })).toBe(false);
    expect(isPunto({ periodo: 202610, valor: 3.1 })).toBe(false);
    expect(isPunto({ periodo: '2026-10', valor: '3.1' })).toBe(false);
    expect(isPunto({ periodo: '2026-10', valor: Number.NaN })).toBe(false);
    expect(isPunto(null)).toBe(false);
    expect(isPunto(undefined)).toBe(false);
    expect(isPunto('2026-10')).toBe(false);
  });
  it('devuelve periodo y valor de cada registro, del más antiguo al más reciente', () => {
    const file = [
      { indicador: 'i', periodo: '2026-10', valor: 3.1, unidad: '%' },
      { indicador: 'i', periodo: '2026-08', valor: 2.7, unidad: '%' },
      { periodo: 'mal', valor: 1 },
      { indicador: 'i', periodo: '2026-09', valor: -0.4, unidad: '%' },
    ];
    expect(puntos(file)).toEqual(THREE);
  });
  it('falla si no es una lista o no trae registros mensuales', () => {
    expect(() => puntos({ periodo: '2026-10', valor: 1 })).toThrow('no es una lista');
    expect(() => puntos([])).toThrow('no trae registros');
    expect(() => puntos([{ periodo: 'x', valor: 1 }])).toThrow('no trae registros');
  });
});

describe('escala', () => {
  it('elige pasos de 1, 2 o 5 por una potencia de 10', () => {
    expect(niceStep(4)).toBe(1);
    expect(niceStep(6)).toBe(2);
    expect(niceStep(8)).toBe(2);
    expect(niceStep(12)).toBe(5);
    expect(niceStep(20)).toBe(5);
    expect(niceStep(30)).toBe(10);
    expect(niceStep(0.4)).toBeCloseTo(0.1, 10);
  });
  it('las marcas incluyen el 0 y cubren todos los valores', () => {
    expect(yTicks([2.7, -0.4, 3.1])).toEqual([-1, 0, 1, 2, 3, 4]);
    expect(yTicks([10.8, 1])).toEqual([0, 5, 10, 15]);
    expect(yTicks([-3, -1])).toEqual([-3, -2, -1, 0]);
    expect(yTicks([0])).toEqual([0, 0.5]);
    expect(yTicks([-3, 5])).toEqual([-4, -2, 0, 2, 4, 6]);
  });
  it('el alto sigue al ancho entre 240 y 360 px', () => {
    expect(frame(300)).toEqual({ w: 300, h: 240, l: 48, r: 88, t: 32, b: 32 });
    expect(frame(600).h).toBe(300);
    expect(frame(1000).h).toBe(360);
  });
});

describe('etiquetas del eje X', () => {
  it('sin dos eneros, etiqueta el primer y el último punto', () => {
    expect(xLabels(THREE, 500)).toEqual([0, 2]);
    expect(xLabels([P('2026-10', 1)], 500)).toEqual([0]);
    expect(xLabels(months(13), 500)).toEqual([0, 12]);
  });
  it('con varios eneros, los etiqueta todos si caben y salta años si no', () => {
    const p = months(100);
    expect(xLabels(p, 1000)).toEqual([0, 12, 24, 36, 48, 60, 72, 84, 96]);
    expect(xLabels(p, 400)).toEqual([0, 24, 48, 72, 96]);
    expect(xLabels(p, 100)).toEqual([0, 60]);
    expect(xLabels(p, 400, 10)).toEqual([0, 12, 24, 36, 48, 60, 72, 84, 96]);
  });
  it('con dos eneros seguidos', () => {
    expect(xLabels([P('2025-01', 1), P('2026-01', 2)], 10)).toEqual([0, 1]);
    expect(xLabels([P('2024-12', 1), ...months(14, 2025)], 500)).toEqual([1, 13]);
  });
});

describe('gráfico', () => {
  const svg = chart(THREE, 640);
  it('dibuja una marca por punto, con su periodo, su valor y su texto', () => {
    expect(svg.match(/<circle /g)).toHaveLength(3);
    expect(svg).toContain('<circle data-testid="chart-point" class="punto" cx="48" cy="98.6" r="3.5" data-periodo="2026-08" data-month="2026-08" data-valor="2.7" role="graphics-symbol" aria-label="agosto 2026: +2,7 %"><title>agosto 2026: +2,7 %</title></circle>');
    expect(svg).toContain('<circle data-testid="chart-point" class="punto" cx="300" cy="257.3" r="3.5" data-periodo="2026-09" data-month="2026-09" data-valor="-0.4" role="graphics-symbol" aria-label="septiembre 2026: -0,4 %"><title>septiembre 2026: -0,4 %</title></circle>');
    expect(svg).toContain('<circle data-testid="chart-point" class="punto punto-ultimo" cx="552" cy="78.1" r="5" data-periodo="2026-10" data-month="2026-10" data-valor="3.1" role="graphics-symbol" aria-label="octubre 2026: +3,1 %"><title>octubre 2026: +3,1 %</title></circle>');
  });
  it('une los puntos con una sola línea', () => {
    expect(svg).toContain('<polyline class="rel-line" data-testid="ipc-chart-series" points="48,98.6 300,257.3 552,78.1"/>');
  });
  it('es un SVG a escala 1:1 con el ancho, con nombre accesible en la frase', () => {
    expect(svg.startsWith('<svg class="rel-svg" viewBox="0 0 640 320" width="640" height="320" role="graphics-document" aria-roledescription="gráfico de líneas" aria-label="Variación anual del IPC general de España, mes a mes" aria-describedby="rel-frase" tabindex="0" data-testid="grafico-ipc">')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
  });
  it('lleva la rejilla con la línea del cero destacada y sus etiquetas', () => {
    expect(svg).toContain('<line class="rel-grid" x1="48" x2="552" y1="288" y2="288"/><text class="rel-axis rel-axis-y" x="40" y="288">-1 %</text>');
    expect(svg).toContain('<line class="rel-zero" x1="48" x2="552" y1="236.8" y2="236.8"/><text class="rel-axis rel-axis-y" x="40" y="236.8">0 %</text>');
    expect(svg).toContain('<line class="rel-grid" x1="48" x2="552" y1="83.2" y2="83.2"/><text class="rel-axis rel-axis-y" x="40" y="83.2">3 %</text>');
    expect(svg).toContain('<text class="rel-axis rel-axis-y" x="40" y="32">4 %</text>');
    expect(svg.match(/rel-zero/g)).toHaveLength(1);
  });
  it('etiqueta el eje X y el último valor directamente junto a la línea', () => {
    expect(svg).toContain('<text class="rel-axis rel-axis-x" x="48" y="306">ago 2026</text><text class="rel-axis rel-axis-x" x="552" y="306">oct 2026</text>');
    expect(svg).toContain('<text class="rel-end" data-testid="ipc-chart-label" x="562" y="78.1">+3,1 %</text><text class="rel-end-name" x="562" y="94.1">IPC general</text>');
  });
  it('sin ancho medido usa 640 px; un solo punto va en el centro', () => {
    expect(chart(THREE, 0)).toBe(svg);
    const one = chart([P('2026-10', 2)], 640);
    expect(one).toContain('cx="300"');
    expect(one).toContain('r="5"');
  });
  it('con muchos puntos las marcas son más pequeñas', () => {
    const big = chart(months(61), 1000);
    expect(big.match(/ r="2"/g)).toHaveLength(60);
    expect(chart(months(60), 1000).match(/ r="3.5"/g)).toHaveLength(59);
  });
  it('anota el máximo solo si hay sitio', () => {
    const p = [P('2026-01', 1), P('2026-02', 5), P('2026-03', 2)];
    expect(chart(p, 536)).toContain('rel-peak');
    expect(chart(p, 535)).not.toContain('rel-peak');
    expect(chart(p, 535)).toContain('</text></g></g><polyline');
  });
  it('encadena rejilla y marcas sin nada entre ellas', () => {
    expect(svg).toContain('</text><line class="rel-zero"');
    expect(svg).toContain('</text></g><g data-testid="grafico-ipc-dato"><circle');
    expect(svg.split('<').map((part) => part.slice(part.indexOf('>') + 1)).join('')).toBe('-1 %0 %1 %2 %3 %4 %ago 2026oct 2026agosto 2026: +2,7 %agosto 2026 2,7septiembre 2026: -0,4 %septiembre 2026 -0,4octubre 2026: +3,1 %octubre 2026 3,1+3,1 %IPC general');
  });
});

describe('nota del máximo', () => {
  const x = (i: number): number => 10 * i + 0.04;
  const y = (v: number): number => 100 - v;
  it('señala el máximo con su valor y su mes, hacia dentro del gráfico', () => {
    expect(peak([P('2026-01', 1), P('2026-02', 5), P('2026-03', 2), P('2026-04', 1)], x, y)).toBe(
      '<text class="rel-peak" text-anchor="start" x="10" y="83">Máximo: +5,0 % (febrero 2026)</text>',
    );
    expect(peak([P('2026-01', 1), P('2026-02', 2), P('2026-03', 5), P('2026-04', 1)], x, y)).toContain('text-anchor="end" x="20"');
    expect(peak([P('2026-01', 5), P('2026-02', 1), P('2026-03', 2)], x, y)).toContain('text-anchor="start" x="0"');
    expect(peak([P('2026-01', 1), P('2026-02', 9), P('2026-03', 2)], x, y)).toContain('text-anchor="start"');
  });
  it('se queda con el primer máximo y no dice nada si es el último punto', () => {
    expect(peak([P('2026-01', 5), P('2026-02', 5), P('2026-03', 1)], x, y)).toContain('enero 2026');
    expect(peak([P('2026-01', 1), P('2026-02', 5)], x, y)).toBe('');
  });
});

describe('tabla', () => {
  it('una fila por punto, en el mismo orden, con el mismo mes y valor', () => {
    expect(tableRows(THREE)).toBe(
      '<tr data-testid="chart-table-row" data-periodo="2026-08" data-month="2026-08"><td>agosto 2026</td><td>2,7</td></tr><tr data-testid="chart-table-row" data-periodo="2026-09" data-month="2026-09"><td>septiembre 2026</td><td>-0,4</td></tr><tr data-testid="chart-table-row" data-periodo="2026-10" data-month="2026-10"><td>octubre 2026</td><td>3,1</td></tr>',
    );
  });
  it('el botón la muestra y la oculta, y lo anuncia', () => {
    const setAttribute = vi.fn<(name: string, value: string) => void>();
    const button = { ...node(), setAttribute };
    const table = node();
    toggle(button, table);
    expect(table.hidden).toBe(false);
    expect(setAttribute).toHaveBeenLastCalledWith('aria-expanded', 'true');
    toggle(button, table);
    expect(table.hidden).toBe(true);
    expect(setAttribute).toHaveBeenLastCalledWith('aria-expanded', 'false');
  });
});

type FakeNode = Nodo & { listeners: Map<string, () => void>; setAttribute: ReturnType<typeof vi.fn<(name: string, value: string) => void>> };

function node(width = 0): FakeNode {
  const listeners = new Map<string, () => void>();
  return {
    innerHTML: 'x',
    textContent: 'x',
    hidden: true,
    clientWidth: width,
    listeners,
    setAttribute: vi.fn<(name: string, value: string) => void>(),
    addEventListener: (type: string, f: () => void) => listeners.set(type, f),
  };
}

function page(): { nodes: Record<string, FakeNode>; doc: { getElementById: (id: string) => FakeNode | null }; win: { listeners: Map<string, () => void>; addEventListener: (t: string, f: () => void) => void } } {
  const nodes: Record<string, FakeNode> = { 'rel-frase': node(), 'rel-grafico': node(640), 'rel-filas': node(), 'rel-boton': node(), 'rel-tabla': node() };
  const listeners = new Map<string, () => void>();
  return { nodes, doc: { getElementById: (id) => nodes[id] ?? null }, win: { listeners, addEventListener: (t, f) => listeners.set(t, f) } };
}

describe('mount', () => {
  it('lee la consulta «serie» y pone la frase, el gráfico y las filas; redibuja al cambiar el ancho', async () => {
    const { nodes, doc, win } = page();
    const load = vi.fn(() => Promise.resolve(THREE as unknown));
    await mount(doc, load, win);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(SERIE_PATH.slice(1));
    expect(nodes['rel-frase']?.textContent).toBe(conclusion(THREE));
    expect(nodes['rel-grafico']?.innerHTML).toBe(chart(THREE, 640));
    expect(nodes['rel-filas']?.innerHTML).toBe(tableRows(THREE));
    (nodes['rel-grafico'] as FakeNode).clientWidth = 320;
    win.listeners.get('resize')?.();
    expect(nodes['rel-grafico']?.innerHTML).toBe(chart(THREE, 320));
    nodes['rel-boton']?.listeners.get('click')?.();
    expect(nodes['rel-tabla']?.hidden).toBe(false);
  });
  it('si el fichero no llega o no vale, lo dice y no dibuja nada', async () => {
    for (const load of [() => Promise.reject(new Error('503')), () => Promise.resolve({})]) {
      const { nodes, doc, win } = page();
      await mount(doc, load, win);
      expect(nodes['rel-frase']?.textContent).toBe('No se han podido cargar los datos del IPC. Vuelve a intentarlo más tarde.');
      expect(nodes['rel-grafico']?.innerHTML).toBe('');
      expect(nodes['rel-filas']?.innerHTML).toBe('x');
      expect(win.listeners.size).toBe(0);
      nodes['rel-boton']?.listeners.get('click')?.();
      expect(nodes['rel-tabla']?.hidden).toBe(false);
    }
  });
});

describe('script de la página', () => {
  it('declara cada función de la lista y arranca la página leyendo el fichero propio del mismo sitio', () => {
    expect(CLIENT_FUNCTIONS).toHaveLength(45);
    for (const f of CLIENT_FUNCTIONS) expect(CLIENT_SCRIPT).toContain(`function ${f.name}(`);
    expect(CLIENT_SCRIPT.startsWith('(function(){\n')).toBe(true);
    expect(CLIENT_SCRIPT).toContain(`${String(n1)}\n${String(monthLabel)}\n`);
    expect(CLIENT_SCRIPT).toContain("\nmount(document,function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);window.ipcEstado=r.headers.get('x-ipc-estado');return r.json()})},window);})();\n");
    expect(CLIENT_SCRIPT).not.toMatch(/ine\.es|INE_MCP|import /);
  });
});

describe('avisos junto al gráfico', () => {
  const estado = (o: unknown): string => JSON.stringify(o);
  it('formatea fechas y meses', () => {
    expect(dmy('2026-11-15')).toBe('15/11/2026');
    expect(dmy('15/11/2026')).toBeUndefined();
    expect(dmy(undefined)).toBeUndefined();
    expect(dmy('x2026-11-15')).toBeUndefined();
    expect(dmy('2026-11-15x')).toBeUndefined();
    expect(monthDe('2026-10')).toBe('octubre de 2026');
  });
  it('dice el último dato disponible con la fecha de la última descarga correcta', () => {
    expect(avisos(estado({ ultima_descarga: '2026-11-15', fallo: true, cambios: [] }))).toEqual(['Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE']);
  });
  it('no avisa sin fallo, sin estado, con estado roto o con fecha rota', () => {
    expect(avisos(estado({ ultima_descarga: '2026-11-15', fallo: false, cambios: [] }))).toEqual([]);
    expect(avisos(estado({ ultima_descarga: 'ayer', fallo: true }))).toEqual([]);
    expect(avisos(estado({ ultima_descarga: '2026-11-15', fallo: 'sí' }))).toEqual([]);
    expect(avisos(null)).toEqual([]);
    expect(avisos(undefined)).toEqual([]);
    expect(avisos('{no')).toEqual([]);
  });
  it('dice dato nuevo y dato revisado con mes, antes y ahora', () => {
    const cambios = [
      { tipo: 'nuevo', periodo: '2026-10' },
      { tipo: 'revisado', periodo: '2026-08', antes: 2.1, ahora: 2.3 },
    ];
    expect(avisos(estado({ ultima_descarga: '2026-11-15', fallo: false, cambios }))).toEqual(['Dato nuevo: octubre de 2026', 'Dato revisado: agosto de 2026, antes 2,1 %, ahora 2,3 %']);
  });
  it('ignora cambios mal formados', () => {
    expect(cambioText(null)).toBeUndefined();
    expect(cambioText({ tipo: 'nuevo', periodo: '2026-13' })).toBeUndefined();
    expect(cambioText({ tipo: 'nuevo', periodo: 5 })).toBeUndefined();
    expect(cambioText({ tipo: 'otro', periodo: '2026-10' })).toBeUndefined();
    expect(cambioText({ tipo: 'otro', periodo: '2026-10', antes: 1, ahora: 2 })).toBeUndefined();
    expect(cambioText({ tipo: 'nuevo', periodo: 'x2026-10' })).toBeUndefined();
    expect(cambioText({ tipo: 'nuevo', periodo: '2026-10x' })).toBeUndefined();
    const mezcla = [{ tipo: 'otro', periodo: '2026-10' }, { tipo: 'nuevo', periodo: '2026-10' }];
    expect(avisos(estado({ ultima_descarga: '2026-11-15', fallo: false, cambios: mezcla }))).toEqual(['Dato nuevo: octubre de 2026']);
    expect(cambioText({ tipo: 'revisado', periodo: '2026-10', antes: 1 })).toBeUndefined();
    expect(cambioText({ tipo: 'revisado', periodo: '2026-10', ahora: 1 })).toBeUndefined();
    expect(avisos(estado({ ultima_descarga: '2026-11-15', fallo: false, cambios: 'x' }))).toEqual([]);
  });
  it('marca cada aviso y cada periodo para las pruebas', () => {
    expect(avisosHtml(['a', 'b'])).toBe('<p class="notice rel-aviso" data-testid="ipc-aviso">a</p><p class="notice rel-aviso" data-testid="ipc-aviso">b</p>');
    expect(avisosHtml([])).toBe('');
    expect(datosHtml(THREE)).toContain('<li data-testid="ipc-dato">agosto de 2026: 2,7 %</li>');
    expect(datosHtml(THREE).match(/<li /g)).toHaveLength(3);
    expect(datosHtml(THREE.slice(0, 2))).toBe('<li data-testid="ipc-dato">agosto de 2026: 2,7 %</li><li data-testid="ipc-dato">septiembre de 2026: -0,4 %</li>');
  });
});

describe('mount con avisos', () => {
  it('mount pinta avisos, lista de datos y marca el gráfico; tolera páginas sin esos nodos', async () => {
    const { nodes, doc, win } = page();
    const setAttribute = vi.fn<(name: string, value: string) => void>();
    nodes['rel-grafico'] = { ...node(640), setAttribute };
    nodes['rel-avisos'] = node();
    nodes['rel-datos'] = node();
    await mount(doc, () => Promise.resolve(THREE as unknown), { ...win, ipcEstado: JSON.stringify({ ultima_descarga: '2026-11-15', fallo: true, cambios: [] }) });
    expect(nodes['rel-avisos']?.innerHTML).toContain('Mostrando el último dato disponible del 15/11/2026');
    expect(nodes['rel-datos']?.innerHTML).toBe(datosHtml(THREE));
    expect(setAttribute).toHaveBeenCalledWith('data-testid', 'ipc-grafico');
    const bare = page();
    await mount(bare.doc, () => Promise.resolve(THREE as unknown), bare.win);
    expect(bare.nodes['rel-frase']?.textContent).toBe(conclusion(THREE));
  });
});

describe('gráfico: datos marcados', () => {
  it('marca cada dato con su periodo y su valor, en orden, dentro del gráfico', () => {
    const svg = chart(THREE, 640);
    const grupos = svg.split('<g data-testid="grafico-ipc-dato"><circle ').slice(1);
    const datos = grupos.map((g) => [
      /data-periodo="([^"]*)"/.exec(g)?.[1],
      /<tspan data-testid="grafico-ipc-dato-periodo">([^<]*)<\/tspan> /.exec(g)?.[1],
      /<tspan data-testid="grafico-ipc-dato-valor">([^<]*)<\/tspan><\/text><\/g>/.exec(g)?.[1],
    ]);
    expect(grupos.every((g) => g.indexOf('</circle><text ') < g.indexOf('<tspan'))).toBe(true);
    expect(datos).toEqual([['2026-08', 'agosto 2026', '2,7'], ['2026-09', 'septiembre 2026', '-0,4'], ['2026-10', 'octubre 2026', '3,1']]);
    expect(svg).toContain('<text class="rel-dato" x="300" y="257.3" text-anchor="start"');
    expect(svg).toContain('<text class="rel-dato" x="552" y="78.1" text-anchor="end"');
  });
  it('con un número par de puntos, la primera mitad sale a la derecha y la segunda a la izquierda', () => {
    const anclas = [...chart([P('2026-01', 1), P('2026-02', 2)], 640).matchAll(/class="rel-dato" [^>]*text-anchor="(\w+)"/g)].map((m) => m[1]);
    expect(anclas).toEqual(['start', 'end']);
  });
  it('el texto de un dato es transparente, no recibe el puntero ni se lee (el punto ya tiene nombre)', () => {
    expect(datoTexto(P('2026-01', 2.84), 10.04, 20.06, true)).toBe(
      '<text class="rel-dato" x="10" y="20.1" text-anchor="start" opacity="0" pointer-events="none" aria-hidden="true"><tspan data-testid="grafico-ipc-dato-periodo">enero 2026</tspan> <tspan data-testid="grafico-ipc-dato-valor">2,8</tspan></text>',
    );
    expect(datoTexto(P('2026-12', 3), 1, 2, false)).toContain('text-anchor="end"');
    expect(datoTexto(P('2026-12', 3), 1, 2, false)).toContain('>diciembre 2026</tspan> <tspan data-testid="grafico-ipc-dato-valor">3,0<');
  });
});

describe('consulta «serie»: datos y marcas (FACT-55)', () => {
  it('puntos lee la respuesta de «serie» (objeto con datos) igual que una lista', () => {
    expect(puntos({ datos: THREE })).toEqual(THREE);
    expect(() => puntos({ datos: 'x' })).toThrow('no es una lista');
    expect(() => puntos(null)).toThrow('no es una lista');
  });
  it('marcasHtml marca cada periodo y cada valor, en orden', () => {
    expect(marcasHtml(THREE.slice(0, 2))).toBe(
      '<li><span data-testid="ipc-periodo">2026-08</span> <span data-testid="ipc-valor">2.7</span></li><li><span data-testid="ipc-periodo">2026-09</span> <span data-testid="ipc-valor">-0.4</span></li>',
    );
    expect(marcasHtml([])).toBe('');
  });
  it('leerEstado devuelve el objeto o null', () => {
    expect(leerEstado('{"a":1}')).toEqual({ a: 1 });
    expect(leerEstado('{no')).toBeNull();
    expect(leerEstado(5)).toBeNull();
    expect(avisos('null')).toEqual([]);
    expect(avisos('{no')).toEqual([]);
  });
  it('avisosMarcados distingue último dato bueno y cambios, con el texto de siempre', () => {
    const estado = JSON.stringify({ ultima_descarga: '2026-11-15', fallo: true, cambios: [{ tipo: 'nuevo', periodo: '2026-10' }] });
    const marca = (id: string, t: string): string => {
      const cambio = t.startsWith('Dato nuevo') ? 'notice-new-data' : 'notice-revised-data';
      const w = id === 'aviso-ultimo-dato-bueno' ? 'notice-last-good' : cambio;
      return `<div data-testid="${w}"><p class="notice rel-aviso" data-testid="ipc-aviso"><span data-testid="${id}"><span data-testid="aviso-datos">${t}</span></span></p></div>`;
    };
    const rev = JSON.stringify({ cambios: [{ tipo: 'revisado', periodo: '2026-08', antes: 2.1, ahora: 2.3 }] });
    expect(avisosMarcados(rev)).toBe(marca('aviso-cambios', 'Dato revisado: agosto de 2026, antes 2,1 %, ahora 2,3 %'));
    expect(avisosMarcados(estado)).toBe(
      marca('aviso-ultimo-dato-bueno', 'Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE') + marca('aviso-cambios', 'Dato nuevo: octubre de 2026'),
    );
    const dos = JSON.stringify({ ultima_descarga: '2026-11-15', fallo: true, cambios: [{ tipo: 'nuevo', periodo: '2026-10' }, { tipo: 'nuevo', periodo: '2026-09' }] });
    expect(avisosMarcados(dos)).toBe(
      marca('aviso-ultimo-dato-bueno', 'Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE') +
        marca('aviso-cambios', 'Dato nuevo: octubre de 2026') +
        marca('aviso-cambios', 'Dato nuevo: septiembre de 2026'),
    );
    expect(avisosMarcados(JSON.stringify({ fallo: false, cambios: [] }))).toBe('');
    expect(avisosMarcados(undefined)).toBe('');
    expect(avisosMarcados('{no')).toBe('');
  });
});

describe('consulta «serie»: montaje y script (FACT-55)', () => {
  it('mount rellena la lista de marcas y carga la dirección y la etiqueta final que se le pasan', async () => {
    const { nodes, doc, win } = page();
    nodes['rel-marcas'] = node();
    const urls: string[] = [];
    const fin = (v: number): string => `fin ${v}`;
    await mount(doc, (u) => { urls.push(u); return Promise.resolve({ datos: THREE }); }, win, 'data/serie/ipc-general/espana.json', fin);
    expect(urls).toEqual(['data/serie/ipc-general/espana.json']);
    expect(nodes['rel-marcas']?.innerHTML).toBe(marcasHtml(THREE));
    expect(nodes['rel-grafico']?.innerHTML).toBe(chart(THREE, 640, fin));
    expect(nodes['rel-grafico']?.innerHTML).toContain('>fin 3.1</text>');
  });
  it('chart escribe la etiqueta final con la función que se le pasa; por defecto, el valor con signo', () => {
    expect(chart(THREE, 640, (v) => `[${v}]`)).toContain('<text class="rel-end" data-testid="ipc-chart-label" x="562" y="78.1">[3.1]</text>');
    expect(chart(THREE, 640)).toBe(chart(THREE, 640, signed));
  });
  it('scriptOf envuelve las funciones y el arranque en una función autoejecutada, una función por línea', () => {
    expect(scriptOf([n1, decimal], 'n1(1);')).toBe(`(function(){\n${String(n1)}\n${String(decimal)}\nn1(1);})();\n`);
    expect(CLIENT_SCRIPT).toBe(scriptOf(CLIENT_FUNCTIONS, `mount(document,${LOADER},window);`) + HISTORIAL_SNIPPET + REGISTRO_SNIPPET);
  });
});

describe('tramo de fechas', () => {
  const YEAR = months(36, 2022);
  it('devuelve los meses del tramo, ambos extremos incluidos', () => {
    const t = tramo(YEAR, '2023-01', '2023-12');
    expect(t).toHaveLength(12);
    expect(t[0]?.periodo).toBe('2023-01');
    expect(t[11]?.periodo).toBe('2023-12');
  });
  it('un solo mes es un tramo válido', () => {
    expect(tramo(YEAR, '2023-05', '2023-05').map((r) => r.periodo)).toEqual(['2023-05']);
  });
  it('si desde es posterior a hasta, falta alguno o no queda ningún mes, devuelve la serie completa', () => {
    expect(tramo(YEAR, '2023-12', '2023-01')).toBe(YEAR);
    expect(tramo(YEAR, '', '2023-01')).toBe(YEAR);
    expect(tramo(YEAR, '2023-01', '')).toBe(YEAR);
    expect(tramo(YEAR, '2030-01', '2030-12')).toBe(YEAR);
  });
  it('escribe una opción por mes con el elegido marcado', () => {
    expect(opcionesHtml(THREE, '2026-09')).toBe(
      '<option value="2026-08">agosto 2026</option><option value="2026-09" selected>septiembre 2026</option><option value="2026-10">octubre 2026</option>',
    );
  });
});

const mando = (): { value: string; innerHTML: string; listeners: Map<string, () => void>; addEventListener: (t: string, f: () => void) => void } => {
  const listeners = new Map<string, () => void>();
  return { value: '', innerHTML: '', listeners, addEventListener: (t, f) => listeners.set(t, f) };
};

describe('mount con selección de tramo', () => {
  it('conecta «Desde», «Hasta» y «Ver todo» a la tabla', async () => {
    const { nodes, doc, win } = page();
    const [desde, hasta, todo] = [mando(), mando(), mando()];
    const ids: Record<string, unknown> = { 'rel-desde': desde, 'rel-hasta': hasta, 'rel-todo': todo };
    const conTramo = { getElementById: (id: string) => (ids[id] ?? doc.getElementById(id)) as FakeNode | null };
    await mount(conTramo, () => Promise.resolve(months(36, 2022) as unknown), win);
    expect(desde.innerHTML).toContain('<option value="2022-01" selected>');
    desde.value = '2023-01';
    hasta.value = '2023-12';
    desde.listeners.get('change')?.();
    expect(nodes['rel-filas']?.innerHTML.match(/<tr /g)).toHaveLength(12);
    todo.listeners.get('click')?.();
    expect(nodes['rel-filas']?.innerHTML.match(/<tr /g)).toHaveLength(36);
  });
});

describe('conectarTramo', () => {
  const setup = (): { desde: ReturnType<typeof mando>; hasta: ReturnType<typeof mando>; todo: ReturnType<typeof mando>; pintar: ReturnType<typeof vi.fn<(v: Punto[]) => void>> } => {
    const [desde, hasta, todo] = [mando(), mando(), mando()];
    const pintar = vi.fn<(v: Punto[]) => void>();
    const ids: Record<string, unknown> = { 'rel-desde': desde, 'rel-hasta': hasta, 'rel-todo': todo };
    conectarTramo((id) => ids[id] ?? null, months(36, 2022), pintar);
    return { desde, hasta, todo, pintar };
  };
  it('rellena los selectores con la serie entera', () => {
    const { desde, hasta } = setup();
    expect(desde.value).toBe('2022-01');
    expect(hasta.value).toBe('2024-12');
    expect(desde.innerHTML).toContain('<option value="2022-01" selected>enero 2022</option>');
    expect(hasta.innerHTML).toContain('<option value="2024-12" selected>diciembre 2024</option>');
  });
  it('pinta el tramo al cambiar un selector y la serie completa con «Ver todo»', () => {
    const { desde, hasta, todo, pintar } = setup();
    desde.value = '2023-01';
    hasta.value = '2023-12';
    desde.listeners.get('change')?.();
    expect(pintar.mock.lastCall?.[0]).toHaveLength(12);
    hasta.listeners.get('change')?.();
    expect(pintar).toHaveBeenCalledTimes(2);
    todo.listeners.get('click')?.();
    expect(pintar.mock.lastCall?.[0]).toHaveLength(36);
    expect(desde.value).toBe('2022-01');
    expect(hasta.value).toBe('2024-12');
  });
  it('un tramo invertido deja la serie completa', () => {
    const { desde, hasta, pintar } = setup();
    desde.value = '2023-12';
    hasta.value = '2023-01';
    desde.listeners.get('change')?.();
    expect(pintar.mock.lastCall?.[0]).toHaveLength(36);
  });
  it('sin los tres controles no hace nada', () => {
    const pintar = vi.fn();
    expect(() => conectarTramo(() => null, THREE, pintar)).not.toThrow();
    expect(() => conectarTramo((id) => (id === 'rel-todo' ? null : mando()), THREE, pintar)).not.toThrow();
    expect(pintar).not.toHaveBeenCalled();
  });
});
