/**
 * Selector de idioma (FACT-100): lo añade public/lang.js a la cabecera común de la portada, de «Relaciones» y del
 * Explorador. Sus dos opciones son botones propios (se alcanzan con Tab y cambian el idioma con Enter o Espacio); el
 * mismo script traduce los textos al inglés y cambia el atributo lang de <html>. Los documentos de las páginas no
 * cambian: lang.js lo carga el script propio de cada página (explore.js, explorador.js y relaciones-filtros.js), con
 * ruta relativa, como los demás recursos, para publicarse bajo una ruta base.
 */
export const LANG_PATH = '/lang.js';

/** El selector tal como lo pone lang.js al final de la cabecera: «Español» elegido y «English». */
export const LANG_SELECTOR =
  '<div class="lang-selector" data-testid="lang-selector" role="group" aria-label="Idioma / Language">' +
  '<button type="button" data-lang="es" data-testid="lang-option-es" lang="es" aria-pressed="true">Español</button>' +
  '<button type="button" data-lang="en" data-testid="lang-option-en" lang="en" aria-pressed="false">English</button></div>';

const CARGA = `var s=document.createElement('script');s.src='${LANG_PATH.slice(1)}';document.head.appendChild(s);`;

/**
 * Sentencia que carga lang.js desde el script de una página. Con `si` (un selector CSS), solo en la página que lo
 * tiene: así un script que comparten varias páginas pone el selector solo en la suya.
 */
export function cargaIdioma(si?: string): string {
  return si === undefined ? `(function(){${CARGA}})();` : `(function(){if(document.querySelector(${JSON.stringify(si)})){${CARGA}}})();`;
}
