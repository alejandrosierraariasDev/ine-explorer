import type { SeriesSource } from './source.js';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const TITLES: Record<string, string> = { ipc: 'IPC', salarios: 'Salarios' };

function safeHref(url: string): string | undefined {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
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

export const FOOTER =
  '<footer><p>Fuente: <a href="https://www.ine.es/">Instituto Nacional de Estadística (INE)</a>. <a href="https://www.ine.es/dyngs/INEbase/listaoperaciones.htm">Operaciones estadísticas del INE</a></p></footer>';

export function renderPage(phrase: string, chart = ''): string {
  return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>IPC frente a salarios</title></head>
<body><main><h1>IPC frente a salarios</h1><p>${escapeHtml(phrase)}</p>${chart}</main>${FOOTER}</body>
</html>`;
}
