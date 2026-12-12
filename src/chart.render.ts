import type { ChartData } from './chart.js';
import type { SeriesSource } from './mcp.js';
import { escapeHtml } from './render.js';

const W = 640;
const H = 320;
const PAD = { l: 50, r: 20, t: 20, b: 60 };
const COLORS = ['#1f5fbf', '#b34700'];

const STYLE = '<style>.point:focus{outline:none;stroke:#000000;stroke-width:3px}.point:focus-visible{outline:none}table:focus{outline:3px solid #000000;outline-offset:2px}</style>';
const INFO = '<text class="focus-info" x="50" y="14" font-size="14" fill="#111111"></text>';
const SCRIPT = `<script>(function(){var pts=[].slice.call(document.querySelectorAll('.chart .point'));var info=document.querySelector('.chart .focus-info');
function show(p){info.textContent=p.getAttribute('data-series')+' '+p.getAttribute('data-year')+': '+p.getAttribute('data-value').replace('.',',');}
function go(i){var n=Math.max(0,Math.min(pts.length-1,i));pts.forEach(function(p,j){p.setAttribute('tabindex',j===n?'0':'-1');});pts[n].focus();}
pts.forEach(function(p,i){p.addEventListener('focus',function(){show(p);});p.addEventListener('blur',function(){info.textContent='';});
p.addEventListener('keydown',function(e){var d={ArrowRight:i+1,ArrowDown:i+1,ArrowLeft:i-1,ArrowUp:i-1,Home:0,End:pts.length-1}[e.key];if(d===undefined)return;e.preventDefault();go(d);});});})();</script>`;

const fmt = (v: number): string => v.toFixed(1).replace('.', ',');

function scale(values: number[]): { min: number; max: number } {
  const min = Math.min(...values, 100);
  const max = Math.max(...values, 100);
  return { min: Math.floor(min - 1), max: Math.ceil(max + 1) };
}

export function renderTable(data: ChartData): string {
  const head = ['Año', ...data.series.map((s) => escapeHtml(s.name))];
  const cells = (i: number): string => data.series.map((s) => '<td>' + fmt(Number(s.values[i])) + '</td>').join('');
  const rows = data.years.map((yr, i) => `<tr><th scope="row">${yr}</th>${cells(i)}</tr>`).join('');
  const ths = head.map((h) => `<th scope="col">${h}</th>`).join('');
  return `<table tabindex="0"><caption>IPC y salarios por año, base 100 en ${data.years[0]}</caption><thead><tr>${ths}</tr></thead><tbody>${rows}</tbody></table>`;
}

export function renderChart(data: ChartData): string {
  const { min, max } = scale(data.series.flatMap((s) => s.values));
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const gaps = data.years.length - 1;
  const x = (i: number): number => PAD.l + (gaps === 0 ? iw / 2 : (i * iw) / gaps);
  const y = (v: number): number => PAD.t + ih - ((v - min) / (max - min)) * ih;
  const parts = data.series.map((s, k) => {
    const color = String(COLORS[k]);
    const name = escapeHtml(s.name);
    const line = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const dots = s.values
      .map((v, i) => {
        const year = String(data.years[i]);
        const value = v.toFixed(1);
        return `<circle class="point" data-series="${name}" data-year="${year}" data-value="${value}" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" fill="${color}" tabindex="${k === 0 && i === 0 ? 0 : -1}" role="img" aria-label="${name} ${year}: ${fmt(v)}"></circle>`;
      })
      .join('');
    const ly = H - 20;
    const lx = PAD.l + k * 120;
    const legend = `<rect x="${lx}" y="${ly - 10}" width="12" height="12" fill="${color}"/><text class="legend" x="${lx + 18}" y="${ly}" font-size="14" fill="#111111">${name}</text>`;
    return `<g class="series" data-series="${name}"><polyline fill="none" stroke="${color}" stroke-width="2" points="${line}"/>${dots}</g>${legend}`;
  });
  const labels = data.years
    .map((yr, i) => `<text x="${x(i).toFixed(1)}" y="${H - 38}" font-size="12" text-anchor="middle" fill="#111111">${yr}</text>`)
    .join('');
  return `<figure><svg role="group" aria-label="IPC frente a salarios, base 100 en ${data.years[0]}" viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" class="chart">${STYLE}${INFO}${parts.join('')}${labels}</svg></figure>${renderTable(data)}${SCRIPT}`;
}

function renderSource(name: string, src: SeriesSource, last: number | undefined): string {
  const lastLabel = last === undefined ? '' : (src.lastByYear.get(last) ?? String(last));
  const filters = src.filters
    .map((f) => `<li>${escapeHtml(f.group)}: ${escapeHtml(f.value)}</li>`)
    .join('');
  return `<section class="source" data-series="${escapeHtml(name)}"><h3>${escapeHtml(name)}</h3><dl>`
    + `<dt>Operación</dt><dd class="source-operation">${escapeHtml(src.operation)}</dd>`
    + `<dt>Tabla</dt><dd class="source-table"><a href="${escapeHtml(src.tableUrl)}" rel="noopener">${escapeHtml(src.table)}</a></dd>`
    + `<dt>Filtros</dt><dd><ul class="source-filters">${filters}</ul></dd>`
    + `<dt>Último dato</dt><dd class="source-last">${escapeHtml(lastLabel)}</dd></dl></section>`;
}

/** Bloque de fuentes bajo el gráfico: una sección por serie, con su último año dibujado. */
export function renderSources(data: ChartData, sources: SeriesSource[]): string {
  const last = data.years[data.years.length - 1];
  const items = data.series.map((s, i) => (sources[i] === undefined ? '' : renderSource(s.name, sources[i], last)));
  return `<section class="sources" aria-label="Fuentes de los datos"><h2>Fuentes</h2>${items.join('')}</section>`;
}
