/**
 * Selector de idioma (FACT-100): va al final de la cabecera común de las páginas. Sus dos opciones son botones propios
 * (se alcanzan con Tab y cambian el idioma con Enter o Espacio); el script public/lang.js los activa, traduce los textos
 * al inglés y cambia el atributo lang de <html>. Lo carga un guion en línea (sin `src`, al final del cuerpo: no cambia la lista de scripts de la página). La ruta es relativa, como las demás, para publicarse bajo una ruta base.
 */
export const LANG_PATH = '/lang.js';

export const LANG_SELECTOR =
  '<div class="lang-selector" data-testid="lang-selector" role="group" aria-label="Idioma / Language">' +
  '<button type="button" data-lang="es" data-testid="lang-option-es" lang="es" aria-pressed="true">Español</button>' +
  '<button type="button" data-lang="en" data-testid="lang-option-en" lang="en" aria-pressed="false">English</button></div>';

/** Guion en línea que carga public/lang.js; va al final del cuerpo, detrás de los demás scripts de la página. */
export const LANG_LOADER =
  `<script>(function(){var s=document.createElement('script');s.src='${LANG_PATH.slice(1)}';document.head.appendChild(s)})()</script>`;

/** Cabecera común marcada para las pruebas (`site-header`) y cerrada con el selector de idioma justo antes de `</header>`. */
export function conSelector(header: string): string {
  return header.replace('<header class="site-header">', '<header class="site-header" data-testid="site-header">').replace('</header>', () => `${LANG_SELECTOR}</header>`);
}
