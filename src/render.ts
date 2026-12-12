export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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
