import type { SeriesSource } from './source.js';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const TITLES: Record<string, string> = { ipc: 'IPC', salarios: 'Salarios' };

function safeHref(url: string): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const u = new URL(url);
  return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
}

function renderPeriod(s: SeriesSource): string {
  if (s.period === undefined) return '';
  const iso = escapeHtml(s.period.iso);
  return `<p class="period">Último dato: <time datetime="${iso}" data-period="${iso}">${escapeHtml(s.period.label)}</time></p>`;
}

function renderSource(s: SeriesSource): string {
  const href = safeHref(s.url);
  const table = href === undefined ? escapeHtml(s.table) : `<a href="${escapeHtml(href)}">${escapeHtml(s.table)}</a>`;
  const filters = s.filters.map((f) => `<li class="filter">${escapeHtml(f.group)}: ${escapeHtml(f.value)}</li>`).join('');
  const period = renderPeriod(s);
  const title = escapeHtml(TITLES[s.series] ?? s.series);
  return `<article class="source" data-series="${escapeHtml(s.series)}"><h3>${title}</h3><p class="operation">Operación: <span>${escapeHtml(s.operation)}</span></p><p class="table">Tabla: ${table}</p>${period}<ul class="filters" aria-label="Filtros aplicados">${filters}</ul></article>`;
}

export function renderSources(sources: SeriesSource[]): string {
  if (sources.length === 0) return '';
  return `<section class="sources" aria-label="Fuente de los datos">${sources.map(renderSource).join('')}</section>`;
}

export const SOURCE_NOTE =
  '<p class="chart-source">Fuente: <a href="https://www.ine.es/">Instituto Nacional de Estadística (INE)</a>. <a href="https://www.ine.es/dyngs/INEbase/listaoperaciones.htm">Operaciones estadísticas del INE</a></p>';

export const FOOTER = '<footer>' + SOURCE_NOTE + '</footer>';

export const PAGE_STYLE =
  '<style>body{font-size:1rem}h1{font-size:3rem;line-height:1.1;margin:0;overflow-wrap:anywhere}section{padding:1.5rem 0}main,footer{max-width:100%}p,li,td,th,caption,a{overflow-wrap:anywhere}table{max-width:100%;font-size:1rem;border-collapse:collapse}svg.chart{max-width:100%;height:auto;overflow:visible}figure{margin:0}.notice{font-size:1rem;background:#fff4ce;color:#3d2e00;border-left:4px solid #6b5200;padding:.5rem 1rem;margin:1rem 0;overflow-wrap:anywhere}@media (max-width:640px){h1{font-size:2.5rem}svg.chart text{font-size:24px}}</style>';

export function renderStaleNotice(periodLabel?: string): string {
  const last = periodLabel === undefined ? '' : ` El último dato publicado es de ${escapeHtml(periodLabel)}.`;
  return `<p class="notice notice-stale" role="status">Aviso: los datos están desactualizados (datos antiguos).${last}</p>`;
}

export function renderPage(phrase: string, chart = '', notice = ''): string {
  const chartSection = chart === '' ? '' : `<section class="chart-section">${chart}${SOURCE_NOTE}</section>`;
  const footer = chart === '' ? FOOTER : '';
  return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>IPC frente a salarios</title>${PAGE_STYLE}</head>
<body><main><section class="headline"><h1>IPC frente a salarios</h1></section>${notice}<section class="phrase"><p>${escapeHtml(phrase)}</p></section>${chartSection}</main>${footer}</body>
</html>`;
}
