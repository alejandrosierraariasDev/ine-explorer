(function(w){var f=w.fetch,c=w.caches;if(!f||!c||w.__respaldoIne){return}w.__respaldoIne=1;var C='ine-explorer-offline-v1';function clave(i){var u=new URL(typeof i==="string"?i:i.url||String(i),w.location.href);return u.origin===w.location.origin?u.href:""}function metodo(i,o){return String((o&&o.method)||i.method||"GET").toUpperCase()}function copia(k,e){return c.match(k).then(function(r){return r||c.match(k,{ignoreSearch:true})}).then(function(r){if(r){return r}throw e})}function guardar(k,r){var x=r.clone();return c.open(C).then(function(s){return s.put(k,x)}).then(function(){return r},function(){return r})}w.fetch=function(i,o){var k=clave(i);if(!k||metodo(i,o)!=="GET"){return f.call(w,i,o)}return f.call(w,i,Object.assign({cache:"no-cache"},o)).then(function(r){return r.status===200?guardar(k,r):r},function(e){return copia(k,e)})}})(window);
(function () {
  var svg = document.querySelector('svg.chart');
  var rows = [].slice.call(document.querySelectorAll('[data-testid="tabla-datos"] tbody tr'));
  var dots = [].slice.call(document.querySelectorAll('.point[data-testid="marcador-ipc"]'));
  if (!svg || !svg.createSVGPoint || rows.length === 0 || dots.length !== rows.length) return;
  var NS = 'http://www.w3.org/2000/svg';
  var data = rows.map(function (tr) {
    var c = tr.children;
    return { year: c[0].textContent, ipc: c[1].textContent, wages: c[2].textContent, x: Number(dots[rows.indexOf(tr)].getAttribute('cx')) };
  });
  var current = -1;
  var hover = false;

  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }

  svg.setAttribute('tabindex', '0');
  var live = document.createElement('div');
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('data-testid', 'chart-live');
  live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  svg.parentNode.appendChild(live);

  var root = el('g', { 'pointer-events': 'none', visibility: 'hidden', 'data-testid': 'chart-tooltip' }, svg);
  var guide = el('line', { y1: '20', y2: '270', style: 'stroke:var(--color-text-muted);stroke-width:1' }, root);
  var box = el('g', {}, root);
  var rect = el('rect', { rx: '6', style: 'fill:var(--color-surface);stroke:var(--color-border);stroke-width:1' }, box);
  var text = el('text', { style: 'fill:var(--color-text);text-anchor:start;dominant-baseline:auto;font-variant-numeric:tabular-nums' }, box);
  function line(label, id, first) {
    var t = el('tspan', { x: '10', dy: first ? '1.2em' : '1.3em' }, text);
    if (label) t.appendChild(document.createTextNode(label + ' '));
    return id ? el('tspan', { 'data-testid': id, style: 'font-weight:700' }, t) : t;
  }
  var yearEl = line('', 'chart-tooltip-year', true);
  var ipcEl = line('IPC', 'chart-tooltip-ipc');
  var wagesEl = line('Salarios', 'chart-tooltip-salarios');

  function place(x) {
    var b = text.getBBox();
    var w = b.x + b.width + 10;
    rect.setAttribute('width', String(w));
    rect.setAttribute('height', String(b.y + b.height + 8));
    var left = x > 400 ? x - 14 - w : x + 14;
    box.setAttribute('transform', 'translate(' + left + ',26)');
    guide.setAttribute('x1', String(x));
    guide.setAttribute('x2', String(x));
  }

  function show(i, announce) {
    current = i;
    var d = data[i];
    yearEl.textContent = d.year;
    ipcEl.textContent = d.ipc;
    wagesEl.textContent = d.wages;
    root.setAttribute('visibility', 'visible');
    place(d.x);
    if (announce) live.textContent = d.year + ': IPC ' + d.ipc + '; Salarios ' + d.wages;
  }

  function hide() {
    root.setAttribute('visibility', 'hidden');
  }

  function nearest(e) {
    var p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    var x = p.matrixTransform(svg.getScreenCTM().inverse()).x;
    var best = 0;
    data.forEach(function (d, i) {
      if (Math.abs(d.x - x) < Math.abs(data[best].x - x)) best = i;
    });
    return best;
  }

  function onPointer(e) {
    hover = true;
    show(nearest(e), false);
  }
  svg.addEventListener('pointermove', onPointer);
  svg.addEventListener('pointerdown', onPointer);
  svg.addEventListener('pointerleave', function (e) {
    hover = false;
    if (e.pointerType === 'mouse' && document.activeElement !== svg) hide();
  });
  svg.addEventListener('focus', function () {
    if (!hover) show(current < 0 ? 0 : current, false);
  });
  svg.addEventListener('blur', function () {
    if (!hover) hide();
  });
  svg.addEventListener('keydown', function (e) {
    if (e.target !== svg || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault();
    var step = e.key === 'ArrowRight' ? 1 : -1;
    var from = current < 0 ? 0 : current;
    show(Math.min(data.length - 1, Math.max(0, from + step)), true);
  });
})();

// Gráfico del IPC de la portada (FACT-55): su script lo añade al final de <main> con los datos de la consulta «serie».
(function () {
  var s = document.createElement('script');
  s.src = 'ipc-portada.js';
  document.head.appendChild(s);
})();

// Cuadrícula de calor de la tasa de paro de la portada (FACT-67): su script añade la sección «Relaciones» a <main> con
// los datos de la consulta «comparar territorios».
(function () {
  var s = document.createElement('script');
  s.src = 'heatmap-portada.js';
  document.head.appendChild(s);
})();

// Sección «Relaciones» de la portada (FACT-71): su script la añade al final de <main> con la consulta «ocupados-sector».
(function () {
  var s = document.createElement('script');
  s.src = 'relaciones-areas.js';
  document.head.appendChild(s);
})();

// Pirámide de población de la sección «Relaciones» de la portada (FACT-76): su script la añade a la sección con la consulta «piramide».
(function () {
  var s = document.createElement('script');
  s.src = 'relaciones-piramide.js';
  document.head.appendChild(s);
})();

// Filtros de la vista del IPC en la dirección (FACT-87): su script añade territorio y periodo a la sección del IPC.
(function () {
  var s = document.createElement('script');
  s.src = 'ipc-filtros.js';
  document.head.appendChild(s);
})();

// Marca de prueba del enlace a «Relaciones» de la cabecera (FACT-88).
(function () {
  var a = document.querySelector('header a[href="relaciones.html"]');
  if (a) a.setAttribute('data-testid', 'nav-relaciones');
})();

// Atrás y adelante (FACT-93): las vistas escriben la dirección con pushState o replaceState; si al volver por el
// historial la consulta es otra, se recarga la página para mostrar los filtros de esa entrada.
(function () {
  if (typeof location !== 'object' || typeof history !== 'object') {
    return;
  }
  var s = location.search;
  ['pushState', 'replaceState'].forEach(function (m) {
    var f = history[m];
    history[m] = function () {
      var r = f.apply(history, arguments);
      s = location.search;
      return r;
    };
  });
  addEventListener('popstate', function () {
    if (location.search !== s) {
      location.reload();
    }
  });
})();

// Enlaces a la página propia de cada vista, sin filtros en la dirección (FACT-94): cada una se abre con sus valores por defecto
// (los mismos de la navegación «Vistas» de esas páginas, src/vistas-nav.ts). El de las áreas va dentro de la marca
// «nav-sectores» (FACT-93), y el bloque lleva la marca «vistas-nav». No es otro <nav>: la portada tiene una sola
// navegación, la de su cabecera. El enlace al Explorador que ya hubiera en <main> pasa al bloque (no se duplica).
(function () {
  var main = document.querySelector('main');
  if (!main) return;
  var vistas = [
    ['nav-ipc', 'ipc.html', 'IPC'],
    ['nav-dispersion', 'dispersion.html', 'Renta y paro'],
    ['nav-calor', 'calor.html', 'Paro por trimestre'],
    ['nav-areas', 'areas.html', 'Empleo por sector', 'nav-sectores'],
    ['nav-piramide', 'piramide.html', 'Pirámide de población'],
    ['nav-explorador', 'explorador.html', 'Explorador']
  ];
  var nav = document.createElement('div');
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', 'Vistas');
  nav.setAttribute('data-testid', 'vistas-nav');
  nav.style.cssText = 'display:flex;flex-wrap:wrap;gap:var(--space-4);margin-block:var(--space-6)';
  vistas.forEach(function (v) {
    var a = (v[0] === 'nav-explorador' && main.querySelector('a[href="explorador.html"]')) || document.createElement('a');
    var antes = a.parentNode;
    a.href = v[1];
    a.textContent = v[2];
    a.setAttribute('data-testid', v[0]);
    if (v[3]) {
      var envoltorio = document.createElement('span');
      envoltorio.setAttribute('data-testid', v[3]);
      envoltorio.appendChild(a);
      nav.appendChild(envoltorio);
    } else {
      nav.appendChild(a);
    }
    if (antes && antes !== main && !antes.firstChild) antes.parentNode.removeChild(antes);
  });
  main.appendChild(nav);
})();
;(function(){var s=navigator.serviceWorker;if(!s){return}function enviar(r){if(r.active){r.active.postMessage({guardar:[location.href].concat(performance.getEntriesByType("resource").filter(function(e){return e.name.indexOf(location.origin)===0&&e.initiatorType!=="fetch"&&e.initiatorType!=="xmlhttprequest"}).map(function(e){return e.name}))})}}s.register("sw.js").then(function(){return s.ready}).then(function(r){enviar(r);addEventListener("load",function(){setTimeout(function(){enviar(r)},1500)})}).catch(function(){})})();
