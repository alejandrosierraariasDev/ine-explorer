import type { ChartData } from './chart.js';
import { escapeHtml } from './render.js';

const W = 640;
const H = 320;
const PAD = { l: 50, r: 20, t: 20, b: 60 };
const COLORS = ['#1f5fbf', '#b34700'];

const fmt = (v: number): string => v.toFixed(1).replace('.', ',');

function scale(values: number[]): { min: number; max: number } {
  const min = Math.min(...values, 100);
  const max = Math.max(...values, 100);
  return { min: Math.floor(min - 1), max: Math.ceil(max + 1) };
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
        return `<circle class="point" data-series="${name}" data-year="${year}" data-value="${value}" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" fill="${color}"><title>${name} ${year}: ${fmt(v)}</title></circle>`;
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
  return `<figure><svg role="img" aria-label="IPC y salarios, base 100 en ${data.years[0]}" viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" class="chart">${parts.join('')}${labels}</svg></figure>`;
}
