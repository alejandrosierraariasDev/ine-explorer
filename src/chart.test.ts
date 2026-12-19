import { describe, expect, it } from 'vitest';
import { chartData } from './chart.js';
import { annotationText, splitNote, chartTitle, exceedSpan, majorYears, renderChart, separate, trendOf, yTicks } from './chart.render.js';
import { PAGE_STYLE, renderPage } from './render.js';

const m = (o: Record<number, number>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
const ipc = m({ 2019: 102, 2020: 104, 2021: 105.5, 2022: 114.4, 2023: 120 });
const sal = m({ 2020: 24000, 2021: 24500, 2022: 25200, 2023: 26400, 2024: 27000 });

describe('chartData', () => {
  it('uses common years and base 100', () => {
    const d = chartData(ipc, sal);
    expect(d?.years).toEqual([2020, 2021, 2022, 2023]);
    expect(d?.series.map((s) => s.name)).toEqual(['IPC', 'Salarios']);
    const [i, s] = d?.series ?? [];
    expect(i?.values[0]).toBe(100);
    expect(s?.values[0]).toBe(100);
  });
  it('computes the base 100 values', () => {
    const [i, s] = chartData(ipc, sal)?.series ?? [];
    expect(i?.values[1]).toBeCloseTo(101.4, 1);
    expect(i?.values[3]).toBeCloseTo(115.4, 1);
    expect(s?.values[1]).toBeCloseTo(102.1, 1);
    expect(s?.values[2]).toBeCloseTo(105, 1);
    expect(s?.values[3]).toBeCloseTo(110, 1);
  });
  it('sorts years', () => {
    expect(chartData(new Map([[2022, 2], [2021, 1]]), new Map([[2022, 2], [2021, 1]]))?.years).toEqual([2021, 2022]);
  });
  it('undefined without common years or zero base', () => {
    expect(chartData(m({ 2020: 1 }), m({ 2021: 1 }))).toBeUndefined();
    expect(chartData(m({ 2020: 0 }), m({ 2020: 1 }))).toBeUndefined();
    expect(chartData(m({ 2020: 1 }), m({ 2020: 0 }))).toBeUndefined();
    expect(chartData(new Map([[2020, 1], [2021, Infinity]]), new Map([[2020, 1], [2021, 1]]))).toBeUndefined();
  });
});

describe('renderChart style block', () => {
  it('keeps the chart style block free of color literals', () => {
    const css = /<style>([\s\S]*?)<\/style>/.exec(renderChart(chartData(ipc, sal)!))?.[1] ?? '';
    expect(css).toContain('.point:focus');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(/);
  });
});

describe('renderChart', () => {
  it('styles focus and keeps a single tab stop before the table', () => {
    const html = renderChart(chartData(ipc, sal)!);
    expect(html).toContain('<style>line,polyline{vector-effect:non-scaling-stroke}polyline{fill-opacity:0;stroke-width:4}.grid{stroke:var(--color-grid)}.axis-line{stroke:var(--color-axis)}.focus-info{fill:var(--color-text)}.axis-x,.axis-y{fill:var(--color-text-muted)}.axis-x{text-anchor:middle;dominant-baseline:text-before-edge}.axis-y{text-anchor:end}.axis-y,.series-label{dominant-baseline:central}.point:focus{stroke:var(--color-focus-chart);stroke-width:3}@media (max-width:640px){.m{display:none}}@media (prefers-reduced-motion:no-preference){.js-draw .series{clip-path:inset(-20px 100% -20px -20px);transition:clip-path .2s ease-out}.drawn .series{clip-path:inset(-20px)}}</style><g data-testid="grafico"><text class="focus-info" x="50" y="14"></text><g aria-hidden="true">');
    expect(html.match(/tabindex="0"/g)).toHaveLength(2);
    expect(html.match(/class="point"[^>]*tabindex="0"/g)).toHaveLength(1);
    expect(html).toContain('data-anio="2020" data-valor="100.0" cx="50" cy="246.7" r="4" tabindex="0"');
    expect(html.indexOf('</svg>')).toBeLessThan(html.indexOf('<table'));
  });
  const render = () => renderChart(chartData(ipc, sal)!);
  it('has points with data attributes and titles', () => {
    const html = render();
    expect(html.match(/class="point"/g)).toHaveLength(8);
    expect(html).toContain('data-anio="2021" data-valor="101.4"');
    expect(html).toContain('data-anio="2023" data-valor="110.0"');
    expect(html).toContain('aria-label="IPC 2021: 101,4"/>');
    expect(html).not.toContain('<title>');
    expect(html).toContain('>Salarios</text>');
    expect(html).toContain('>2023</text>');
    expect(html).toContain('base 100 en 2020');
    expect(html).not.toContain('2019');
    expect(html).not.toContain('2024');
  });
  it('spreads the years evenly along the x axis', () => {
    const html = render();
    expect(html).toContain('data-anio="2020" data-valor="100.0" cx="50"');
    expect(html).toContain('data-anio="2021" data-valor="101.4" cx="240"');
    expect(html).toContain('data-anio="2022" data-valor="110.0" cx="430"');
    expect(html).toContain('data-anio="2023" data-valor="115.4" cx="620"');
  });
  it('draws lines with distinct colors', () => {
    const html = render();
    expect(html.match(/<polyline/g)).toHaveLength(2);
    expect(html).toContain('stroke="var(--color-series-ipc)"');
    expect(html).toContain('stroke="var(--color-series-wages)"');
  });
  it('handles a single year and a flat range', () => {
    const one = renderChart({ years: [2020], series: [{ name: 'a<b', values: [100] }, { name: 'b', values: [100] }] });
    expect(one).toContain('cx="335"');
    expect(one).toContain('a&lt;b');
    expect(one).toContain('cy="140"');
  });
  it('page includes the chart', () => {
    expect(renderPage('f', render())).toContain('<svg');
    expect(renderPage('f')).not.toContain('<svg');
    expect(renderPage('f')).toContain('<p data-testid="descripcion">f</p></section></main>');
  });
});

describe('renderChart series fill', () => {
  it('fills the markers from their series group', () => {
    const html = renderChart(chartData(ipc, sal)!);
    expect(html).toContain('<g fill="var(--color-series-ipc)"><g class="series"><polyline data-testid="serie-ipc"');
    expect(html).toContain('<g fill="var(--color-series-wages)"><g class="series"><polyline data-testid="serie-salarios"');
    expect(html).not.toMatch(/class="series"[^>]*fill=/);
    expect(html).not.toMatch(/class="point"[^>]*fill=/);
  });
});

describe('renderChart draw animation', () => {
  const html = renderChart({ years: [2020, 2021], series: [{ name: 'IPC', values: [100, 110] }, { name: 'Salarios', values: [100, 105] }] });
  it('has pathLength and reduced-motion guarded css', () => {
    expect(html.match(/<polyline data-testid="serie-(ipc|salarios)" stroke="var\(--color-series-(ipc|wages)\)"/g)).toHaveLength(2);
    expect(html.match(/<polyline[^>]*stroke-dasharray="8"/g)).toHaveLength(1);
    expect(html).toContain('stroke="var(--color-series-ipc)" points=');
    expect(html).toContain('stroke="var(--color-series-wages)" stroke-dasharray="8" points=');
    expect(html).not.toContain('pathLength');
    expect(html).not.toContain('stroke-dashoffset');
    expect(html).toContain('@media (prefers-reduced-motion:no-preference)');
    expect(html).toContain('.series{clip-path:inset(-20px 100% -20px -20px);transition:clip-path .2s ease-out}');
    expect(html).toContain('.drawn .series{clip-path:inset(-20px)}');
    expect(html).not.toContain('infinite');
    expect(html).not.toContain('scroll-behavior');
  });
  it('script draws when visible or shortly after load, skipping with reduce', () => {
    expect(html).toContain("<script>{let svg=document.querySelector('.chart');if(svg&&!matchMedia('(prefers-reduced-motion: reduce)').matches){svg.classList.add('js-draw');let d=");
    expect(html).toContain("let d=()=>svg.classList.add('drawn');new IntersectionObserver((e,o)=>e[0].isIntersecting&&(d(),o.disconnect())).observe(svg);onload=()=>setTimeout(d,300)}let P=");
    expect(html).not.toContain('getBoundingClientRect');
  });
});

describe('renderChart single year', () => {
  it('centres a lone point', () => {
    const html = renderChart({ years: [2020], series: [{ name: 'IPC', values: [100] }, { name: 'Salarios', values: [100] }] });
    expect(html).toContain('data-anio="2020"');
    expect(html).toContain('cx="335"');
  });
});

describe('renderChart exact', () => {
  it('fixes coordinates, legend, labels and separators', () => {
    const html = renderChart({ years: [2020, 2021], series: [{ name: 'IPC', values: [100, 110] }, { name: 'Salarios', values: [100, 105] }] });
    expect(html).toContain('points="50,240 620,40"');
    expect(html).toContain('points="50,240 620,140"');
    expect(html).toContain('cx="620" cy="40"');
    expect(html).toContain('x="616" y="136" width="8"');
    expect(html).toContain('<rect data-testid="punto-salarios" class="point"');
    expect(html.match(/<circle [^>]*\/>/g)).toHaveLength(2);
    expect(html).not.toContain('</circle>');
    expect(html).not.toContain('</rect>');
    expect(html).not.toContain('xmlns');
    expect(html).toContain('<text x="50" y="282" class="axis-x" data-testid="etiqueta-anio">2020</text><text x="620" y="282" class="axis-x" data-testid="etiqueta-anio">2021</text></g><g fill="var(--color-series-ipc)"><g class="series"><polyline data-testid="serie-ipc"');
    expect(html).toContain('aria-label="IPC 2020: 100,0"/><circle data-testid="punto-ipc" class="point" data-anio="2021"');
    expect(html).toContain('</g><g fill="var(--color-series-wages)"><g class="series"><polyline data-testid="serie-salarios"');
    expect(html.match(/<g aria-hidden="true">/g)).toHaveLength(1);
    expect(html).toContain('>Salarios</text></g><g class="note"');
    expect(html.match(/<g /g)).toHaveLength(7);
    expect(html.match(/<\/g>/g)).toHaveLength(7);
    expect(html).not.toContain('class="legend"');
    expect(html).toContain('viewBox="-20 0 800 320" class="chart" data-testid="chart">');
    // Las marcas de las dos historias conviven: tarjeta y <svg> (chart-card, chart) y sus envoltorios (tarjeta-grafico, grafico).
    expect(html.startsWith('<figure role="none" data-testid="tarjeta-grafico"><figure class="chart-card" data-testid="chart-card"><figcaption>')).toBe(true);
    expect(html).toContain('</tspan></text></g></g></svg></figure></figure><div class="table-card"');
    for (const id of ['tarjeta-grafico', 'chart-card', 'chart', 'grafico']) expect(html.split(`data-testid="${id}"`)).toHaveLength(2);
    expect(html.match(/<figure[ >]/g)).toHaveLength(2);
    expect(html.match(/<\/figure>/g)).toHaveLength(2);
  });
  it('draws a y axis grid with one label per line at the same height', () => {
    const html = renderChart({ years: [2020, 2021], series: [{ name: 'IPC', values: [100, 110] }, { name: 'Salarios', values: [100, 105] }] });
    const grid = [...html.matchAll(/class="grid" x1="50" x2="620" y1="([\d.]+)" y2="([\d.]+)"\/>/g)];
    const labels = [...html.matchAll(/<text class="axis-y" data-testid="etiqueta-valor" x="42" y="([\d.]+)">(\d+)<\/text>/g)];
    expect(grid.map((g) => g[1])).toEqual(['260', '200', '140', '80', '20']);
    expect(grid.map((g) => g[2])).toEqual(grid.map((g) => g[1]));
    expect(labels.map((l) => l[1])).toEqual(grid.map((g) => g[1]));
    expect(labels.map((l) => l[2])).toEqual(['99', '102', '105', '108', '111']);
    expect(html).toContain('<g aria-hidden="true"><line class="grid" x1="50" x2="620" y1="260"');
    expect(html).toContain('99</text><line class="grid"');
    expect(html).toContain('111</text><line class="axis-line axis-line-x" x1="50" y1="270" x2="620" y2="270"/><line class="axis-line axis-line-y" x1="50" y1="20" x2="50" y2="270"/><text x="50" y="282" class="axis-x" data-testid="etiqueta-anio">2020</text>');
  });
});

describe('renderChart series labels', () => {
  it('labels each series next to its last point, in the group that gives the series its colour', () => {
    const html = renderChart({ years: [2020, 2021], series: [{ name: 'IPC', values: [100, 110] }, { name: 'Salarios', values: [100, 105] }] });
    expect(html).toContain('aria-label="IPC 2021: 110,0"/></g><text class="series-label" data-testid="etiqueta-serie" aria-hidden="true" x="630" y="40">IPC</text></g><g fill="var(--color-series-wages)">');
    expect(html).toContain('aria-label="Salarios 2021: 105,0"/></g><text class="series-label" data-testid="etiqueta-serie" aria-hidden="true" x="630" y="140">Salarios</text></g><g class="note"');
    expect(html.match(/class="series-label"/g)).toHaveLength(2);
    expect(html).not.toMatch(/class="series-label"[^>]*fill=/);
    expect(html.match(/tabindex=/g)).toHaveLength(5);
  });
  it('keeps the labels out of the .series groups, which stay clipped until the chart is drawn', () => {
    const html = renderChart({ years: [2020, 2021], series: [{ name: 'IPC', values: [100, 110] }, { name: 'Salarios', values: [100, 105] }] });
    const clipped = html.match(/<g class="series"[\s\S]*?<\/g>/g) ?? [];
    expect(clipped).toHaveLength(2);
    for (const g of clipped) {
      expect(g).toMatch(/^<g class="series"><polyline /);
      expect(g.match(/class="point"/g)).toHaveLength(2);
      expect(g).not.toContain('<text');
    }
  });
  it('pushes the two labels apart, around their midpoint, when the series end close together', () => {
    const close = renderChart({ years: [2020, 2021], series: [{ name: 'IPC', values: [100, 104] }, { name: 'Salarios', values: [100, 104.2] }] });
    expect(close).toContain('cx="620" cy="88.6"');
    expect(close).toContain('x="616" y="77.7"');
    expect(close).toContain('x="630" y="106.1">IPC<');
    expect(close).toContain('x="630" y="64.1">Salarios<');
  });
  it('puts the label of a single year next to its only point', () => {
    const one = renderChart({ years: [2020], series: [{ name: 'IPC', values: [100] }, { name: 'Salarios', values: [100] }] });
    expect(one).toContain('x="345" y="119">IPC<');
    expect(one).toContain('x="345" y="161">Salarios<');
  });
});

describe('renderChart colours', () => {
  it('takes every colour from a token: no literal, keyword or none in the markup', () => {
    const html = renderChart({ years: [2020, 2021], series: [{ name: 'IPC', values: [100, 110] }, { name: 'Salarios', values: [100, 105] }] });
    const svg = html.slice(html.indexOf('<svg'), html.indexOf('</svg>'));
    const colours = [...svg.matchAll(/ (?:fill|stroke)="([^"]*)"/g)].map((m) => m[1]);
    expect(colours).toEqual(['var(--color-series-ipc)', 'var(--color-series-ipc)', 'var(--color-series-wages)', 'var(--color-series-wages)']);
    expect(svg).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(|currentColor|fill:none|fill="none"/);
    expect(svg).not.toMatch(/\sstyle="/);
  });
});

describe('renderChart script', () => {
  const html = renderChart({ years: [2020], series: [{ name: 'IPC', values: [100] }, { name: 'Salarios', values: [100] }] });
  it('starts by looking for the chart and only animates it when motion is allowed', () => {
    expect(html).toContain("<script>{let svg=document.querySelector('.chart');if(svg&&!matchMedia('(prefers-reduced-motion: reduce)').matches){svg.classList.add('js-draw');");
    expect(html).not.toContain('performance.mark');
  });
  it('announces the focused point with its accessible name', () => {
    expect(html).toContain("p.onfocus=()=>I.textContent=p.ariaLabel;p.onblur=()=>I.textContent='';");
    expect(html).toContain("I=svg.querySelector('.focus-info')");
  });
  it('moves a single tab stop with the arrows, Home and End, and ends the script cleanly', () => {
    expect(html).toContain('{ArrowRight:i+1,ArrowDown:i+1,ArrowLeft:i-1,ArrowUp:i-1,Home:0,End:P.length-1}[e.key],q=P[n]||p;');
    expect(html).toContain('if(n!=null){e.preventDefault();P.forEach(x=>x.tabIndex=x==q?0:-1);q.focus()}');
    expect(html.endsWith('}</script>')).toBe(true);
    expect(html).not.toContain('addEventListener');
  });
});

describe('yTicks', () => {
  it('gives at least three evenly spaced ticks', () => {
    expect(yTicks(99, 111)).toEqual([99, 102, 105, 108, 111]);
    expect(yTicks(99, 101)).toEqual([99, 100, 101]);
    expect(yTicks(99, 104)).toEqual([99, 101, 103]);
    expect(yTicks(90, 130)).toEqual([90, 100, 110, 120, 130]);
  });
});

describe('separate', () => {
  it('keeps far apart values', () => {
    expect(separate(10, 60)).toEqual([10, 60]);
    expect(separate(60, 10)).toEqual([60, 10]);
    expect(separate(10, 52)).toEqual([10, 52]);
    expect(separate(26, 10, 16)).toEqual([26, 10]);
  });
  it('spreads close values around their midpoint keeping order, one mobile text line apart by default', () => {
    expect(separate(10, 51)).toEqual([9.5, 51.5]);
    expect(separate(51, 10)).toEqual([51.5, 9.5]);
    expect(separate(30, 30)).toEqual([9, 51]);
    expect(separate(10, 14, 20)).toEqual([2, 22]);
    expect(separate(14, 10, 20)).toEqual([22, 2]);
  });
});

describe('renderChart accessibility', () => {
  const html = renderChart({ years: [2010, 2015], series: [{ name: 'IPC', values: [100, 104.53] }, { name: 'Salarios', values: [100, 98] }] });
  it('has one tab stop and accessible names on every point', () => {
    expect(html.match(/tabindex="0"/g)).toHaveLength(2); // primer punto y tabla
    expect(html.match(/tabindex="-1"/g)).toHaveLength(3);
    expect(html).toContain('role="img" aria-label="IPC 2015: 104,5"');
    expect(html).toContain('aria-label="Salarios 2015: 98,0"');
    expect(html).toContain('<svg role="group"');
  });
  it('has a focus indicator style and live info text', () => {
    expect(html).toContain('.point:focus{');
    expect(html).toContain('class="focus-info"');
    expect(html).toContain('<script>');
    expect(html).toContain('ArrowRight');
  });
  it('renders a table with headers and one row per year', () => {
    expect(html).toContain('<th scope="col">Año</th><th scope="col">IPC</th><th scope="col">Salarios</th>');
    expect(html).toContain('<tr><th scope="row" data-testid="celda-anio">2015</th><td>104,5</td><td>98,0</td></tr>');
    expect(html.match(/<tr><th scope="row" data-testid="celda-anio">/g)).toHaveLength(2);
    expect(html).toContain('</td></tr><tr><th scope="row" data-testid="celda-anio">');
  });
});

it('places given sources right after the figure, and nothing when absent', () => {
  const d = { years: [2020, 2021], series: [{ name: 'IPC', values: [100, 101] }, { name: 'Salarios', values: [100, 102] }] };
  expect(renderChart(d, '<S/>')).toContain('</svg></figure></figure><S/><div class="table-card"');
  expect(renderChart(d)).toContain('</svg></figure></figure><div class="table-card"');
});

/** Texto de la nota, sin las marcas de sus líneas. */
const noteText = (html: string): string => [...html.matchAll(/<tspan [^>]*>([^<]*)<\/tspan>/g)].map((t) => t[1] ?? '').join('');

describe('title and annotation', () => {
  const d = chartData(ipc, sal)!;
  it('title follows trend', () => {
    expect(chartTitle('loss')).toContain('perdido');
    expect(chartTitle('loss')).not.toContain('ganado');
    expect(chartTitle('gain')).toContain('ganado');
    expect(chartTitle('gain')).not.toContain('perdido');
    expect(renderChart(d, '', 'gain')).toContain('ganado poder');
    expect(renderChart(d)).toContain('perdido poder');
    expect(trendOf(d)).toBe('loss');
  });
  it('without a given trend, the title follows the last year shown: loss only when wages end below the CPI', () => {
    expect(trendOf(years(2020, [100, 101], [100, 105]))).toBe('gain');
    expect(trendOf(years(2020, [100, 105], [100, 105]))).toBe('gain');
    expect(trendOf(years(2020, [100, 105], [100, 101]))).toBe('loss');
    expect(renderChart(years(2020, [100, 101], [100, 105]))).toContain('<figcaption>Los salarios han ganado poder adquisitivo frente al IPC</figcaption>');
  });
  it('annotation years come from data', () => {
    expect(exceedSpan(d)).toEqual([2022, 2023]);
    const html = renderChart(d);
    expect(noteText(html)).toBe('IPC sube más que salarios: 2022–2023');
    expect(html).toContain('class="ann"');
    expect(annotationText([2015, 2016])).toContain('2015–2016');
    expect(annotationText([2015, 2016])).toBe('IPC sube más que salarios: 2015–2016');
    expect(annotationText([2016, 2016])).toBe('IPC sube más que salarios en 2016');
  });
});

/** Datos del gráfico con años consecutivos desde `from` y los niveles dados de cada serie. */
const years = (from: number, ipcV: number[], salV: number[]) =>
  chartData(m(Object.fromEntries(ipcV.map((v, i) => [from + i, v]))), m(Object.fromEntries(salV.map((v, i) => [from + i, v]))))!;

describe('annotation span by yearly growth', () => {
  it('annotation compares yearly growth, not levels', () => {
    const e = years(2018, [100, 101, 102, 104, 108, 112, 113], [100, 102, 104, 105, 106, 107, 112]);
    expect(exceedSpan(e)).toEqual([2021, 2023]);
    const html = renderChart(e);
    expect(noteText(html)).toBe('IPC sube más que salarios: 2021–2023');
    expect(html).not.toContain('2024–');
    const xOf = (yr: number) => new RegExp(`<text x="([\\d.]+)" y="[\\d.]+" class="axis-x[^"]*"[^>]*>${yr}<`).exec(html)?.[1];
    const line = /<line class="ann" data-testid="anotacion-conector" x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/.exec(html);
    expect(xOf(2023)).not.toBe(xOf(2021));
    expect(line?.[1]).toBe(xOf(2023));
    expect(line?.[2]).toBe(xOf(2023));
  });
  it('detects 2015–2016 even when wage level stays above', () => {
    const e = years(2012, [100, 100, 100, 103, 106, 107, 108], [100, 110, 120, 122, 124, 130, 140]);
    expect(e.series[1]?.values.every((v, i) => v >= Number(e.series[0]?.values[i]))).toBe(true);
    expect(exceedSpan(e)).toEqual([2015, 2016]);
    const html = renderChart(e);
    expect(noteText(html)).toBe('IPC sube más que salarios: 2015–2016');
    expect(html).not.toContain('2021');
    expect(html).not.toContain('2023');
  });
});

describe('annotation span when the CPI grows more in several runs', () => {
  it('picks the longest run, whatever the lead of the others', () => {
    // runs: 2011–2012 (2) and 2014–2016 (3)
    expect(exceedSpan(years(2010, [100, 105, 110, 110, 115, 120, 126, 126], [100, 100, 100, 101, 101, 101, 101, 130]))).toEqual([2014, 2016]);
    // runs: 2011–2013 (3, small lead) and 2015 (1, big lead) → the longest, though earlier and with less lead
    expect(exceedSpan(years(2010, [100, 101, 102, 103, 103, 120, 120], [100, 100, 100, 100, 110, 110, 130]))).toEqual([2011, 2013]);
    // runs: 2011 (1, big lead) and 2013–2015 (3, small lead)
    expect(exceedSpan(years(2010, [100, 120, 120, 121, 122, 123], [100, 100, 130, 130, 130, 130]))).toEqual([2013, 2015]);
  });
  it('on runs of the same length, picks the one where the CPI leads most (yearly leads added up)', () => {
    // runs: 2011–2012 (leads 5,0 + 4,8 points) and 2015–2016 (4,5 + 4,3) → the earlier one leads more
    expect(exceedSpan(years(2010, [100, 105, 110, 110, 110, 115, 120], [100, 100, 100, 101, 102, 102, 102]))).toEqual([2011, 2012]);
    // runs: 2011–2012 (leads 1 + 10 points) and 2014–2015 (5 + 1): the sum decides, not the difference
    expect(exceedSpan(years(2010, [100, 101, 111.1, 111.1, 116.655, 117.82], [100, 100, 100, 120, 120, 120]))).toEqual([2011, 2012]);
    // runs: 2011 (1 point) and 2013 (8,9 points) → the later one leads more
    expect(exceedSpan(years(2010, [100, 101, 101, 110], [100, 100, 105, 105]))).toEqual([2013, 2013]);
  });
  it('on a full tie (same length, same lead) picks the latest run', () => {
    // exact in floating point: both runs double the CPI while wages stay flat
    expect(exceedSpan(years(2010, [100, 200, 200, 400], [100, 100, 200, 200]))).toEqual([2013, 2013]);
  });
  it('a year in which both grow the same is not part of any run', () => {
    expect(exceedSpan(years(2010, [100, 110], [100, 110]))).toBeUndefined();
    expect(exceedSpan(years(2010, [100, 110, 121, 140], [100, 100, 110, 110]))).toEqual([2013, 2013]);
    expect(exceedSpan(years(2010, [100], [100]))).toBeUndefined();
  });
});

describe('note next to the IPC point', () => {
  it('splitNote breaks at the space nearest the middle and keeps the text whole', () => {
    expect(splitNote('IPC sube más que salarios en 2022')).toEqual(['IPC sube más que ', 'salarios en 2022']);
    expect(splitNote('IPC sube más que salarios: 2021–2023')).toEqual(['IPC sube más que ', 'salarios: 2021–2023']);
  });
  it('the note sits on the IPC point of the last year of the run, inside the chart, with hooks', () => {
    const one = years(2010, [100, 101, 110, 111], [100, 105, 106, 120]);
    expect(exceedSpan(one)).toEqual([2012, 2012]);
    const html = renderChart(one);
    expect(noteText(html)).toBe('IPC sube más que salarios en 2012');
    expect(html).toContain('<text x="430" y="282" class="axis-x" data-testid="etiqueta-anio">2012</text>');
    expect(html).toContain('data-testid="grafico"');
    expect(html.match(/data-testid="anotacion-2022"/g)).toHaveLength(1);
    expect(html.match(/data-testid="punto-ipc" class="point" data-anio="2012"/g)).toHaveLength(1);
    expect(html.match(/data-testid="anotacion-conector"/g)).toHaveLength(1);
    const g = /<line class="ann" data-testid="anotacion-conector" x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"\/>/.exec(html);
    expect(g?.[1]).toBe('430');
    expect(g?.[3]).toBe('430');
    expect(g?.[2]).toBe(/cx="430" cy="([\d.]+)"/.exec(html)?.[1]);
    expect(html).not.toMatch(/<line class="ann"[^>]*y1="330"/);
    expect(html).toContain('viewBox="-20 0 800 320"');
  });
  it('the note goes below the point when it does not fit above, and above it otherwise', () => {
    const guide = (html: string): [number, number] => {
      const g = /<line class="ann" data-testid="anotacion-conector" x1="[\d.]+" y1="([\d.]+)" x2="[\d.]+" y2="([\d.]+)"/.exec(html);
      return [Number(g?.[1]), Number(g?.[2])];
    };
    const [hy1, hy2] = guide(renderChart(years(2010, [100, 130, 131], [100, 100, 100])));
    expect(hy2).toBeGreaterThan(hy1);
    const [ly1, ly2] = guide(renderChart(years(2010, [100, 100, 101, 99, 106], [100, 130, 100, 100, 100])));
    expect(ly2).toBeLessThan(ly1);
    expect(renderChart(years(2010, [100, 130, 131], [100, 100, 100]))).toContain('<tspan x="');
  });
});

/**
 * Bloque completo de la nota: guía [x, y1, y2], centro del texto y segunda línea. Las dos líneas se anclan en el
 * extremo de la guía (y2) por su línea base y se desplazan en em: encima, -1.45em y -.25em (la 2.ª acaba en y2);
 * debajo, .95em y 2.15em (la 1.ª empieza en y2). Así la guía toca el texto a cualquier tamaño de letra.
 */
const noteBlock = ([px, y1, y2]: [string, string, string], cx: string, l2: string, anchor = 'middle'): string => {
  const at = `x="${cx}" y="${y2}"`;
  const above = Number(y2) < Number(y1);
  const text = above
    ? `<text class="ann-t" text-anchor="${anchor}"><tspan ${at} dy="-1.45em">IPC sube más que </tspan><tspan ${at} dy="-.25em">${l2}</tspan></text>`
    : `<text class="ann-t" text-anchor="${anchor}"><tspan ${at} dy=".95em">IPC sube más que </tspan><tspan ${at} dy="2.15em">${l2}</tspan></text>`;
  return `<g class="note" data-testid="anotacion-2022"><line class="ann" data-testid="anotacion-conector" x1="${px}" y1="${y1}" x2="${px}" y2="${y2}"/>${text}</g>`;
};

describe('note geometry, exact', () => {
  it('fits just above the point at the top limit, centred clear of the right edge', () => {
    // y(104) = 260 - 5/8 * 240 = 110 = 20 (top) + 14 (gap) + 2 * 38 (worst-case lines)
    const html = renderChart(years(2010, [100, 100, 104], [100, 106, 106]));
    expect(html).toContain(
      '<g class="note" data-testid="anotacion-2022"><line class="ann" data-testid="anotacion-conector" x1="620" y1="110" x2="620" y2="96"/>' +
        '<text class="ann-t" text-anchor="middle"><tspan x="450" y="96" dy="-1.45em">IPC sube más que </tspan><tspan x="450" y="96" dy="-.25em">salarios en 2012</tspan></text></g>',
    );
  });
  it('goes below the point when it misses the top limit by less than its own height', () => {
    // y(104,5) = 260 - 5,5/8 * 240 = 95 < 110: does not fit above
    expect(renderChart(years(2010, [100, 100, 104.5], [100, 106, 106]))).toContain(
      '<g class="note" data-testid="anotacion-2022"><line class="ann" data-testid="anotacion-conector" x1="620" y1="95" x2="620" y2="109"/>' +
        '<text class="ann-t" text-anchor="middle"><tspan x="450" y="109" dy=".95em">IPC sube más que </tspan><tspan x="450" y="109" dy="2.15em">salarios en 2012</tspan></text></g>',
    );
  });
  it('goes below the point when it does not fit above', () => {
    // y(131) = 260 - 32/33 * 240 = 27.3; the text starts 14 below it
    expect(renderChart(years(2010, [100, 130, 131], [100, 100, 100]))).toContain(noteBlock(['620', '27.3', '41.3'], '450', 'salarios: 2011–2012'));
  });
  it('is centred clear of the left edge when the point is near it', () => {
    // point of 2011 at x = 50 + 570/4 = 192.5; y(110) = 260 - 11/42 * 240 = 197.1. Neither side is free of the
    // rising wages line, so the note is centred on [50, 390] and lifted above the wages line at x = 390
    // (y = 117.9): its edge is at 117.9 - 14 = 103.9
    expect(renderChart(years(2010, [100, 110, 110, 110, 110], [100, 100, 120, 130, 140]))).toContain(noteBlock(['192.5', '197.1', '103.9'], '220', 'salarios en 2011'));
  });
  it('ends just right of the point when it is far from both edges, above the lines it covers', () => {
    // text ends at 430 + 8 = 438 and covers [98, 438]; the highest line there is the IPC at x = 438 (y = 139.5)
    const html = renderChart(years(2010, [100, 101, 110, 111], [100, 105, 106, 120]));
    expect(html).toContain(noteBlock(['430', '140', '125.5'], '438', 'salarios en 2012', 'end'));
    expect(html).toContain('<circle data-testid="punto-ipc" class="point" data-anio="2012" data-valor="110.0" cx="430" cy="140"');
  });
  it('the note lines are offset in em from the guide end: up above the point, down below it', () => {
    const above = renderChart(years(2010, [100, 101, 110, 111], [100, 105, 106, 120]));
    expect(above.match(/dy="[^"]*"/g)).toEqual(['dy="-1.45em"', 'dy="-.25em"']);
    const below = renderChart(years(2010, [100, 130, 131], [100, 100, 100]));
    expect(below.match(/dy="[^"]*"/g)).toEqual(['dy=".95em"', 'dy="2.15em"']);
    expect(above).not.toContain('dominant-baseline=');
    expect(PAGE_STYLE).toContain('.ann-t{fill:var(--color-text)}');
    expect(PAGE_STYLE).not.toMatch(/\.ann-t\{[^}]*dominant-baseline/);
  });
});

describe('annotation absence', () => {
  it('no annotation when wages never trail', () => {
    const e = chartData(m({ 2015: 100, 2016: 101 }), m({ 2015: 100, 2016: 120 }))!;
    expect(exceedSpan(e)).toBeUndefined();
    expect(renderChart(e)).not.toContain('class="ann"');
    expect(renderChart(e)).not.toContain('anotacion');
    expect(renderChart(e)).not.toContain('anotacion-conector');
    expect(renderChart(e)).not.toContain('class="note"');
    expect(renderChart(e)).toContain('>Salarios</text></g></g></svg></figure></figure>');
    expect(renderChart(e)).toContain('class="chart" data-testid="chart"><style>');
    expect(renderChart(e)).toContain('</style><g data-testid="grafico"><text class="focus-info"');
  });
  it('no span unless both series are there to compare', () => {
    const rising = { name: 'IPC', values: [100, 110, 121] };
    const flat = { name: 'Salarios', values: [100, 100, 100] };
    const yrs = [2010, 2011, 2012];
    expect(exceedSpan({ years: yrs, series: [rising, flat] })).toEqual([2011, 2012]);
    expect(exceedSpan({ years: yrs, series: [rising] })).toBeUndefined();
    expect(exceedSpan({ years: yrs, series: [] })).toBeUndefined();
  });
  it('has no color literals', () => {
    expect(renderChart(chartData(ipc, sal)!)).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(/);
  });
});

describe('majorYears', () => {
  it('keeps every year when they fit', () => {
    expect([...majorYears(3, 285)]).toEqual([0, 1, 2]);
  });
  it('thins crowded years keeping first and last', () => {
    const m = majorYears(11, 57);
    expect(m.has(0)).toBe(true);
    expect(m.has(10)).toBe(true);
    const idx = [...m].sort((a, b) => a - b);
    idx.slice(1).forEach((v, i) => expect((v - Number(idx[i])) * 57).toBeGreaterThanOrEqual(100));
  });
  it('spreads the kept years evenly', () => {
    expect([...majorYears(11, 57)].sort((a, b) => a - b)).toEqual([0, 2, 4, 6, 8, 10]);
  });
  it('keeps every year when each one gets exactly the slot it needs', () => {
    expect([...majorYears(3, 100)]).toEqual([0, 1, 2]);
  });
  it('keeps at least the first and the last year however crowded', () => {
    expect([...majorYears(3, 10)].sort((a, b) => a - b)).toEqual([0, 2]);
    expect([...majorYears(5, 10)].sort((a, b) => a - b)).toEqual([0, 4]);
  });
  it('handles a single year', () => {
    expect([...majorYears(1, 570)]).toEqual([0]);
  });
});

describe('renderChart thinned axis', () => {
  const ipcV = [100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110];
  const salV = [100, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111];
  const html = renderChart(years(2010, ipcV, salV));
  it('marks only the evenly spread years as visible on narrow screens', () => {
    expect(html.match(/class="axis-x" data-testid="etiqueta-anio"/g)).toHaveLength(6);
    expect(html.match(/class="axis-x m"/g)).toHaveLength(5);
  });
  it('keeps the first and last year visible at the ends of the axis', () => {
    expect(html).toContain('<text x="50" y="282" class="axis-x" data-testid="etiqueta-anio">2010</text>');
    expect(html).toContain('<text x="620" y="282" class="axis-x" data-testid="etiqueta-anio">2020</text>');
    expect(html).toContain('<text x="164" y="282" class="axis-x" data-testid="etiqueta-anio">2012</text>');
  });
  it('hides the in-between years on narrow screens', () => {
    expect(html).toContain('<text x="107" y="282" class="axis-x m" data-testid="etiqueta-anio">2011</text>');
    expect(html).not.toMatch(/class="axis-x" data-testid="etiqueta-anio">2011</);
  });
});
