import type { ChartData } from './chart.js';
import { escapeHtml } from './render.js';

const W = 640;
const H = 320;
const PAD = { l: 50, r: 20, t: 20, b: 60 };
const COLORS = ['#1f5fbf', '#b34700'];

const STYLE = '<style>.point:focus{outline:none;stroke:var(--color-focus-chart);stroke-width:3px}.point:focus-visible{outline:none}.table-card:focus{outline:3px solid var(--color-accent);outline-offset:2px}@media (prefers-reduced-motion: no-preference){.chart.js-draw .series{clip-path:inset(-20px 100% -20px -20px);transition:clip-path 1.5s ease-out}.chart.js-draw.drawn .series{clip-path:inset(-20px -20px -20px -20px)}}</style>';
const INFO = '<text class="focus-info" x="50" y="14" font-size="14" fill="#111111"></text>';
const SCRIPT = `<script>(function(){var svg=document.querySelector('.chart');if(svg&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&'IntersectionObserver' in window){svg.classList.add('js-draw');var io=new IntersectionObserver(function(es){if(es.some(function(e){return e.isIntersecting;})){svg.classList.add('drawn');io.disconnect();}});io.observe(svg);}var pts=[].slice.call(document.querySelectorAll('.chart .point'));var info=document.querySelector('.chart .focus-info');
function show(p){info.textContent=p.getAttribute('data-series')+' '+p.getAttribute('data-year')+': '+p.getAttribute('data-value').replace('.',',');}
function go(i){var n=Math.max(0,Math.min(pts.length-1,i));pts.forEach(function(p,j){p.setAttribute('tabindex',j===n?'0':'-1');});pts[n].focus();}
pts.forEach(function(p,i){p.addEventListener('focus',function(){show(p);});p.addEventListener('blur',function(){info.textContent='';});
p.addEventListener('keydown',function(e){var d={ArrowRight:i+1,ArrowDown:i+1,ArrowLeft:i-1,ArrowUp:i-1,Home:0,End:pts.length-1}[e.key];if(d===undefined)return;e.preventDefault();go(d);});});})();</script>`;

const dash = (k: number): string => (k === 0 ? '' : ' stroke-dasharray="8 5"');

function marker(k: number, cx: number, cy: number, pre: string, post: string): string {
  if (k === 0) return `<circle ${pre}cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4" ${post}></circle>`;
  return `<rect ${pre}x="${(cx - 4).toFixed(1)}" y="${(cy - 4).toFixed(1)}" width="8" height="8" ${post}></rect>`;
}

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
  return `<div class="table-card" role="region" aria-label="Tabla de datos" tabindex="0"><table><caption>IPC y salarios por año, base 100 en ${data.years[0]}</caption><thead><tr>${ths}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function renderChart(data: ChartData, sources = ''): string {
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
        const pre = `class="point" data-series="${name}" data-year="${year}" data-value="${value}" `;
        const post = `fill="${color}" tabindex="${k === 0 && i === 0 ? 0 : -1}" role="img" aria-label="${name} ${year}: ${fmt(v)}"`;
        return marker(k, x(i), y(v), pre, post);
      })
      .join('');
    const ly = H - 8;
    const lx = PAD.l + k * 120;
    const sample = `<line x1="${lx}" y1="${ly - 5}" x2="${lx + 24}" y2="${ly - 5}" stroke="${color}" stroke-width="2"${dash(k)}/>`;
    const swatch = marker(k, lx + 12, ly - 5, '', `fill="${color}"`);
    const legend = `${sample}${swatch}<text class="legend" x="${lx + 30}" y="${ly}" font-size="14" fill="#111111">${name}</text>`;
    return `<g class="series" data-series="${name}"><polyline fill="none" stroke="${color}" stroke-width="2"${dash(k)} points="${line}"/>${dots}</g>${legend}`;
  });
  const labels = data.years
    .map((yr, i) => `<text x="${x(i).toFixed(1)}" y="${H - 38}" font-size="12" text-anchor="middle" fill="#111111">${yr}</text>`)
    .join('');
  return `<figure><svg role="group" aria-label="IPC frente a salarios, base 100 en ${data.years[0]}" viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" class="chart">${STYLE}${INFO}${parts.join('')}${labels}</svg></figure>${sources}${renderTable(data)}${SCRIPT}`;
}
