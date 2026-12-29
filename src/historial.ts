/**
 * «Atrás» y «adelante» en las vistas (FACT-93). Cada cambio de filtro escribe una entrada en el historial con
 * `pushState` (la dirección guarda filtros, territorio y periodo), pero eso no cambia la vista al volver: el navegador
 * solo restaura la dirección y avisa con `popstate`. Las vistas se montan leyendo la dirección, así que al llegar un
 * `popstate` que cambia la query se recarga la página en esa misma entrada (sin añadir entradas al historial). Los
 * cambios solo de ancla no recargan.
 *
 * Es un fragmento autónomo (se añade a los scripts publicados: public/explore.js, el de Relaciones y el del Explorador).
 */
export const HISTORIAL_SNIPPET =
  ";(function(){if(typeof location!=='object'||typeof history!=='object')return;var s=location.search;['pushState','replaceState'].forEach(function(m){var f=history[m];history[m]=function(){var r=f.apply(history,arguments);s=location.search;return r}});" +
  "addEventListener('popstate',function(){if(location.search!==s)location.reload()})})();\n";
