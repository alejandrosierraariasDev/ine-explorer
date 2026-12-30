// Selector de idioma (FACT-100): «Español» (por defecto) y «English». Con English traduce los textos visibles de la página
// (también los que otros scripts añaden después) y con Español devuelve los originales. No traduce los datos del INE
// (data-testid="data-content") ni el propio selector. El atributo lang de <html> sigue al idioma elegido.
(function (document) {
  'use strict';
  var PHRASES = {
    'ine-explorer': 'ine-explorer', 'gráfico': 'chart', 'gráficos': 'charts', 'datos': 'data', 'fuentes': 'sources', 'fuente': 'source', 'relaciones': 'relationships',
    'portada': 'home', 'explorador': 'explorer', 'serie': 'series', 'series': 'series', 'contrato': 'contract', 'consulta': 'query', 'consultas': 'queries',
    'ipc frente a salarios': 'CPI versus wages', 'ipc': 'CPI', 'salarios': 'wages', 'salario': 'wage', 'índice de precios de consumo': 'Consumer Price Index',
    'poder adquisitivo': 'purchasing power', 'han ganado': 'have gained', 'han perdido': 'have lost', 'ganado': 'gained', 'perdido': 'lost',
    'sube más que': 'rises faster than', 'operación': 'operation', 'tabla': 'table', 'último dato': 'latest data point', 'último': 'latest', 'última': 'latest',
    'filtros': 'filters', 'filtro': 'filter', 'año': 'year', 'años': 'years', 'mes': 'month', 'meses': 'months', 'trimestre': 'quarter', 'trimestres': 'quarters',
    'base 100': 'base 100', 'por año': 'by year', 'por mes': 'by month', 'por trimestre': 'by quarter', 'por territorio': 'by territory', 'por sector': 'by sector',
    'por comunidad autónoma': 'by autonomous community', 'comunidad autónoma': 'autonomous community', 'comunidades autónomas': 'autonomous communities',
    'por sexo y edad': 'by sex and age', 'por persona': 'per person', 'por grupo de edad': 'by age group', 'grupo de edad': 'age group', 'grupos de edad': 'age groups',
    'renta y paro': 'income and unemployment', 'renta neta media': 'average net income', 'renta': 'income', 'paro': 'unemployment', 'tasa de paro': 'unemployment rate',
    'media anual': 'annual average', 'empleo por sector': 'employment by sector', 'empleo': 'employment', 'pirámide de población': 'population pyramid',
    'población': 'population', 'ocupados por sector': 'employed by sector', 'ocupados': 'employed', 'sector': 'sector', 'sectores': 'sectors',
    'agricultura': 'agriculture', 'industria': 'industry', 'construcción': 'construction', 'servicios': 'services', 'económico': 'economic',
    'territorio': 'territory', 'territorios': 'territories', 'territorio seleccionado': 'selected territory', 'todos': 'all', 'ninguno': 'none',
    'españa': 'Spain', 'andalucía': 'Andalusia', 'aragón': 'Aragon', 'asturias': 'Asturias', 'baleares': 'Balearic Islands', 'canarias': 'Canary Islands',
    'cantabria': 'Cantabria', 'castilla y león': 'Castile and León', 'castilla-la mancha': 'Castile-La Mancha', 'cataluña': 'Catalonia',
    'comunidad valenciana': 'Valencian Community', 'extremadura': 'Extremadura', 'galicia': 'Galicia', 'madrid': 'Madrid', 'murcia': 'Murcia', 'navarra': 'Navarre',
    'país vasco': 'Basque Country', 'la rioja': 'La Rioja', 'ceuta': 'Ceuta', 'melilla': 'Melilla', 'nacional': 'national',
    'instituto nacional de estadística': 'National Statistics Institute', 'operaciones estadísticas del ine': 'INE statistical operations',
    'encuesta de población activa': 'Labour Force Survey', 'encuesta de condiciones de vida': 'Living Conditions Survey',
    'estadística continua de población': 'Continuous Population Statistics', 'encuesta trimestral de coste laboral': 'Quarterly Labour Cost Survey',
    'cargando': 'loading', 'no se han podido cargar': 'could not load', 'vuelve a intentarlo más tarde': 'try again later', 'ver tabla de datos': 'show data table',
    'tabla de datos': 'data table', 'tabla de datos del gráfico': 'chart data table', 'variación anual': 'annual change', 'variación': 'change', 'general': 'general',
    'tramo de fechas': 'date range', 'tramo de trimestres': 'quarter range', 'unidad de los valores': 'unit of the values', 'desde': 'from', 'hasta': 'to',
    'toda la serie': 'whole series', 'arrastra sobre el gráfico para elegir un tramo de trimestres': 'drag across the chart to choose a range of quarters',
    'o usa': 'or use', 'elegir territorio y años': 'choose territory and years', 'año de inicio': 'start year', 'año final': 'end year',
    'un punto por territorio': 'one point per territory', 'con el último año que tienen las dos series': 'with the latest year both series have',
    'las 17 comunidades autónomas': 'the 17 autonomous communities', 'en miles de personas': 'in thousands of people', 'como % del total': 'as % of the total',
    'ambos sexos': 'both sexes', 'total de edades': 'all ages', 'en los últimos 12 trimestres': 'over the last 12 quarters', 'personas': 'people', 'persona': 'person',
    'barras': 'bars', 'contorno': 'outline', 'edad': 'age', 'sexo': 'sex', 'hombres': 'men', 'mujeres': 'women', 'vistas': 'views', 'páginas': 'pages',
    'consulta «serie»': 'series query', 'contrato de las consultas': 'queries contract', 'idioma': 'language', 'aviso': 'notice',
    'los datos están desactualizados': 'the data is out of date', 'enero': 'January', 'febrero': 'February', 'marzo': 'March', 'abril': 'April', 'mayo': 'May',
    'junio': 'June', 'julio': 'July', 'agosto': 'August', 'septiembre': 'September', 'octubre': 'October', 'noviembre': 'November', 'diciembre': 'December',
    'primer': 'first', 'segundo': 'second', 'tercer': 'third', 'cuarto': 'fourth', 'indicador': 'indicator', 'compara dos indicadores por territorio': 'compare two indicators by territory',
    'tasa': 'rate', 'media': 'average', 'total': 'total', 'totales': 'total', 'neta': 'net', 'índice': 'index', 'cifras': 'figures', 'concentran': 'account for',
    'de los ocupados en': 'of those employed in', 'mostrando el último dato disponible del': 'showing the latest available data point from', 'no se pudo actualizar desde el ine': 'could not be updated from the INE',
    'el grupo más poblado': 'the most populated group', 'frente a': 'versus', 'en lo que va de año': 'year to date', 'mensual': 'monthly', 'anual': 'annual',
    'entre': 'between', 'los': 'the', 'las': 'the', 'el': 'the', 'la': 'the', 'del': 'of the', 'de': 'of', 'en': 'in', 'por': 'by', 'con': 'with', 'y': 'and', 'o': 'or',
    'un': 'a', 'una': 'a', 'que': 'that', 'su': 'its', 'sus': 'their', 'al': 'to the', 'para': 'for', 'es': 'is', 'son': 'are', 'no': 'no', 'más': 'more', 'tarde': 'later',
    'mismo': 'same', 'cambia': 'changes', 'sin': 'without', 'dos': 'two', 'solo': 'only', 'hay': 'there are', 'se': '', 'han': 'have', 'ha': 'has', 'ver': 'view'
  };
  var KEYS = Object.keys(PHRASES).sort(function (a, b) { return b.length - a.length; });
  var WORD = new RegExp('(^|[^\\p{L}\\p{N}_-])(' + KEYS.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')(?![\\p{L}\\p{N}_-])', 'giu');
  var RULES = [
    [/^Entre (\d+) y (\d+), los salarios han (ganado|perdido) un ([\d,.]+) % de poder adquisitivo frente al IPC\.$/, function (m) { return 'Between ' + m[1] + ' and ' + m[2] + ', wages have ' + (m[3] === 'ganado' ? 'gained' : 'lost') + ' ' + m[4] + ' % of purchasing power against the CPI.'; }],
    [/^Los salarios han (ganado|perdido) poder adquisitivo frente al IPC$/, function (m) { return 'Wages have ' + (m[1] === 'ganado' ? 'gained' : 'lost') + ' purchasing power against the CPI'; }],
    [/^salarios en (\d+)$/, function (m) { return 'wages in ' + m[1]; }],
    [/^salarios: (.+)$/, function (m) { return 'wages: ' + m[1]; }]
  ];
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1 };
  var ATTRS = ['aria-label', 'title', 'placeholder', 'alt'];
  var records = new Map();
  var observer = null;

  function translate(text) {
    var lead = /^\s*/.exec(text)[0];
    var core = text.trim();
    if (core === '' || !/\p{L}/u.test(core)) return text;
    for (var i = 0; i < RULES.length; i++) {
      var m = RULES[i][0].exec(core);
      if (m) return lead + RULES[i][1](m) + text.slice(lead.length + core.length);
    }
    var out = core.replace(WORD, function (all, pre, word) {
      var en = PHRASES[word.toLowerCase()];
      if (en === undefined || en === '') return pre;
      var cap = word.charAt(0) !== word.charAt(0).toLowerCase() && en.charAt(0) === en.charAt(0).toLowerCase();
      return pre + (cap ? en.charAt(0).toUpperCase() + en.slice(1) : en);
    });
    return lead + out.replace(/ {2,}/g, ' ') + text.slice(lead.length + core.length);
  }

  function excluded(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    return el === null || !!SKIP[el.tagName] || el.closest('[data-testid="data-content"],.lang-selector') !== null;
  }

  function put(node, key, value) {
    var rec = records.get(node) || {};
    rec[key] = rec[key] || { orig: value, shown: value };
    records.set(node, rec);
    return rec[key];
  }

  function doText(node) {
    var rec = records.get(node);
    if (rec && rec.t && rec.t.shown === node.nodeValue) return;
    var out = translate(node.nodeValue);
    if (out === node.nodeValue) return;
    records.delete(node);
    var r = put(node, 't', node.nodeValue);
    r.shown = out;
    node.nodeValue = out;
  }

  function doAttr(el, name) {
    var v = el.getAttribute(name);
    if (v === null) return;
    var rec = records.get(el);
    if (rec && rec[name] && rec[name].shown === v) return;
    var out = translate(v);
    if (out === v) return;
    if (rec) delete rec[name];
    var r = put(el, name, v);
    r.shown = out;
    el.setAttribute(name, out);
  }

  function doTree(root) {
    if (root.nodeType === 3) { if (!excluded(root)) doText(root); return; }
    if (root.nodeType !== 1 || excluded(root)) return;
    ATTRS.forEach(function (a) { doAttr(root, a); });
    for (var c = root.firstChild; c !== null; c = c.nextSibling) doTree(c);
  }

  function onMutations(list) {
    list.forEach(function (m) {
      if (m.type === 'characterData') { if (!excluded(m.target)) doText(m.target); }
      else if (m.type === 'attributes') { if (!excluded(m.target)) doAttr(m.target, m.attributeName); }
      else m.addedNodes.forEach(doTree);
    });
  }

  function restore() {
    records.forEach(function (rec, node) {
      if (rec.t && node.nodeValue === rec.t.shown) node.nodeValue = rec.t.orig;
      ATTRS.forEach(function (a) { if (rec[a] && node.getAttribute && node.getAttribute(a) === rec[a].shown) node.setAttribute(a, rec[a].orig); });
    });
    records.clear();
  }

  function setLang(lang) {
    var root = document.documentElement;
    if (observer !== null) { observer.disconnect(); observer = null; }
    restore();
    root.setAttribute('lang', lang);
    if (lang === 'en') {
      doTree(root);
      observer = new MutationObserver(onMutations);
      observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }
    document.querySelectorAll('.lang-selector [data-lang]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
    });
  }

  // La portada no lleva el selector en su documento (su presupuesto de bytes no deja sitio): lo añade este script, junto con
  // las marcas de prueba de su contenido principal y de los datos del INE (fichas y avisos), que no se traducen.
  function prepararPortada() {
    var header = document.querySelector('header.site-header');
    if (header !== null && header.querySelector('.lang-selector') === null) {
      header.insertAdjacentHTML('beforeend', '<div class="lang-selector" data-testid="lang-selector" role="group" aria-label="Idioma / Language">' +
        '<button type="button" data-lang="es" data-testid="lang-option-es" lang="es" aria-pressed="true">Español</button>' +
        '<button type="button" data-lang="en" data-testid="lang-option-en" lang="en" aria-pressed="false">English</button></div>');
      header.setAttribute('data-testid', 'site-header');
    }
    var main = document.querySelector('main');
    if (main !== null && document.querySelector('[data-testid="page-content"]') === null) main.setAttribute('data-testid', 'page-content');
    document.querySelectorAll('.source dd, .notice-stale').forEach(function (el) { el.setAttribute('data-testid', 'data-content'); });
  }
  prepararPortada();

  var style = document.createElement('style');
  style.textContent = '.lang-selector{display:flex;gap:var(--space-1,4px);flex:0 0 auto;margin-left:auto}' +
    '.lang-selector button{font:inherit;color:var(--color-text,#F0EEE9);background:var(--color-surface,#1B1E21);border:1px solid var(--color-border,#ffffff33);border-radius:var(--radius-md,6px);padding:var(--space-1,4px) var(--space-2,8px);min-height:2rem;cursor:pointer}' +
    '.lang-selector button[aria-pressed="true"]{background:var(--color-accent,#85CED1);color:var(--color-bg,#121416);font-weight:700}' +
    '.lang-selector button:focus-visible{outline:3px solid var(--color-accent,#85CED1);outline-offset:2px}';
  document.head.appendChild(style);
  document.querySelectorAll('.lang-selector [data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { setLang(b.getAttribute('data-lang')); });
  });
  document.documentElement.setAttribute('lang', 'es');
})(document);
