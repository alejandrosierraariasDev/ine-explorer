/**
 * Uso sin conexión (FACT-95), sin dependencias ni servicios de pago. Dos piezas:
 *
 * - Un service worker propio que solo atiende los documentos y los recursos estáticos (scripts, estilos, fuentes,
 *   iconos): responde primero con la red y guarda cada respuesta buena del propio origen; si la red falla (o responde
 *   con error) sirve la última guardada. No atiende las peticiones de datos de los scripts (`fetch`, destino vacío):
 *   esas siguen yendo de la página a la red tal cual, como sin worker.
 * - Un fragmento en el `<head>` de la portada, «Relaciones» y «Explorador» (`RESPALDO_HEAD`) que envuelve `fetch` de
 *   la página: guarda cada respuesta 200 de datos del propio origen y, si la red falla, da la última guardada.
 *
 * Así las tres páginas abren sin red con los datos de la última visita con conexión. Con red, todo se pide con
 * `cache: 'no-cache'` para revalidar siempre con el servidor y no recibir copias viejas de la caché HTTP.
 * Al activarse, el worker toma el control de las páginas abiertas (`clients.claim`); con red todo sigue yendo a la red.
 */
export const SW_PATH = '/sw.js';
export const SW_CACHE = 'ine-explorer-offline-v1';

/**
 * Lo que el worker guarda él mismo al activarse, relativo a su ámbito (la ruta base de la web): los documentos de la
 * portada, «Relaciones» y «Explorador» y sus scripts. Así quedan guardados aunque la primera visita (que el worker
 * aún no controla) salga de la página antes de que esta termine de guardarlos.
 */
export const SW_PAGINAS = ['./', 'relaciones.html', 'explorador.html', 'explore.js', 'relaciones.js', 'explorador.js'];

/**
 * Script del service worker. La instalación no depende de la red (solo `skipWaiting`): si dependiera de pedir algo
 * lento, el worker no llegaría a activarse y sin red nada abriría. Al activarse toma el control de las páginas
 * abiertas, para guardar también lo que carguen después, y guarda por su cuenta `SW_PAGINAS` (sin retrasar la
 * activación: si la red es lenta, las páginas no esperan). Los mensajes `{ guardar: [urls] }` de la página guardan lo
 * que cargó (con `waitUntil`, así se guarda aunque la página se cierre enseguida).
 */
export const SW_SCRIPT = `var CACHE='${SW_CACHE}';
function guardable(r){return r&&r.status===200&&r.type==='basic'}
function guardar(req,res){var c=res.clone();return caches.open(CACHE).then(function(k){return k.put(req,c)}).catch(function(){})}
function viaRed(req){return fetch(req,{cache:'no-cache'}).then(function(res){if(guardable(res)){guardar(req,res)}return res})}
function respaldo(req){return caches.match(req,{ignoreVary:true}).then(function(r){return r||caches.match(req,{ignoreSearch:true,ignoreVary:true})})}
function responder(req){return viaRed(req).then(function(res){return res.ok?res:respaldo(req).then(function(r){return r||res})},function(e){return respaldo(req).then(function(r){if(r)return r;throw e})})}
function recargar(u){var q=new Request(u);return fetch(q,{cache:'no-cache'}).then(function(r){if(guardable(r))return guardar(q,r)}).catch(function(){})}
function propia(u){try{return new URL(u).origin===self.location.origin}catch(e){return false}}
var PAGINAS=${JSON.stringify(SW_PAGINAS)};
function precargar(){return Promise.all(PAGINAS.map(function(p){return recargar(new URL(p,self.registration.scope).href)}))}
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());precargar()});
self.addEventListener('fetch',function(e){var q=e.request,u=new URL(q.url);if(q.method!=='GET'||!q.destination||u.origin!==self.location.origin||u.pathname.slice(-7)==='/health')return;e.respondWith(responder(q))});
self.addEventListener('message',function(e){var l=e.data&&e.data.guardar;if(!Array.isArray(l))return;e.waitUntil(Promise.all(l.filter(propia).map(recargar)))});
`;

/**
 * Respaldo de los datos en la página: envuelve `fetch` (una sola vez) para las peticiones GET del propio origen.
 * Con red, revalida con el servidor y guarda la respuesta 200 antes de entregarla; si la red falla, da la copia
 * guardada (de la misma URL o, si no hay, de la misma ruta). Sin `caches` (contexto no seguro) no cambia nada.
 */
export const RESPALDO_SNIPPET =
  `(function(w){var f=w.fetch,c=w.caches;if(!f||!c||w.__respaldoIne){return}w.__respaldoIne=f;var C='${SW_CACHE}',L='ine-guardado';` +
  'function clave(i){var u=new URL(typeof i==="string"?i:i.url||String(i),w.location.href);return u.origin===w.location.origin?u.href:""}' +
  'function metodo(i,o){return String((o&&o.method)||i.method||"GET").toUpperCase()}' +
  'function fechas(){try{return JSON.parse(w.localStorage.getItem(L))||{}}catch(e){return{}}}' +
  'function anota(k){try{var m=fechas(),n=new Date().toISOString();m[k]=n;m[w.location.href]=n;w.localStorage.setItem(L,JSON.stringify(m))}catch(e){}}' +
  'function dia(i){var d=new Date(i);return("0"+d.getDate()).slice(-2)+"/"+("0"+(d.getMonth()+1)).slice(-2)+"/"+d.getFullYear()}' +
  'function fecha(k){var m=fechas(),v=m[k]||m[w.location.href];if(!v){var t=Object.keys(m).map(function(x){return m[x]}).sort();v=t[t.length-1]}return v}' +
  'function aviso(k){var i=fecha(k),d=w.document;if(!i||!d||!d.createElement){return}function poner(){if(d.getElementById("aviso-sin-conexion")){return}var e=d.createElement("p");e.id="aviso-sin-conexion";e.setAttribute("role","status");e.setAttribute("data-testid","aviso-sin-conexion");' +
  'e.textContent="Sin conexi\u00f3n: mostrando datos guardados del "+dia(i);' +
  'e.style.cssText="box-sizing:border-box;max-width:100%;margin:0;padding:.75rem 1rem;background:var(--color-notice-bg,#24282C);color:var(--color-notice-text,#F0EEE9);border-bottom:1px solid var(--color-notice-border,#ffffff1a);font:inherit;font-size:.9375rem;line-height:1.4;overflow-wrap:anywhere;word-break:break-word";' +
  'var m=d.querySelector("main"),b=d.body;if(m&&m.parentNode){m.parentNode.insertBefore(e,m)}else if(b){b.insertBefore(e,b.firstChild)}}' +
  'if(d.readyState==="loading"){d.addEventListener("DOMContentLoaded",poner)}else{poner()}}' +
  'function copia(k,e){return c.match(k).then(function(r){return r||c.match(k,{ignoreSearch:true})}).then(function(r){if(r){aviso(k);return r}throw e})}' +
  'function guardar(k,r){var x=r.clone();return c.open(C).then(function(s){return s.put(k,x)}).then(function(){anota(k);return r},function(){return r})}' +
  'if(w.navigator&&w.navigator.onLine===false){aviso(w.location.href)}' +
  'w.fetch=function(i,o){var k=clave(i);if(!k||metodo(i,o)!=="GET"){return f.call(w,i,o)}' +
  'return f.call(w,i,Object.assign({cache:"no-cache"},o)).then(function(r){return r.status===200?guardar(k,r):r},function(e){return copia(k,e)})}})(window);';

/** El respaldo como `<script>` en línea, al principio del `<head>`: corre antes que cualquier script que pida datos. */
export const RESPALDO_HEAD = `<script>${RESPALDO_SNIPPET}</script>`;

/**
 * Registro del worker, al final de los scripts de la portada, «Relaciones» y «Explorador»: ruta relativa para la web
 * publicada bajo un subdirectorio. Además la propia página guarda su documento y lo que ha cargado (salvo las
 * peticiones de datos, que guarda el respaldo) sin esperar al worker, al ejecutarse y otra vez tras la carga. La lista
 * sale de los recursos ya cargados y de los scripts y estilos del documento (un script puede ejecutarse antes de
 * constar como cargado). Al salir de la página, si el worker ya está activo, le pide que lo guarde él: así se guarda
 * aunque se salga enseguida. Usa el `fetch` sin el envoltorio del respaldo, para no anotar fechas ni poner el aviso.
 */
export const REGISTRO_SNIPPET =
  `;(function(w){var c=w.caches,f=w.__respaldoIne||w.fetch,s=(w.navigator||{}).serviceWorker,d=w.document,activo;` +
  'function propia(u){return typeof u==="string"&&u.indexOf(w.location.origin+"/")===0}' +
  'function cargados(){return w.performance.getEntriesByType("resource").filter(function(e){return e.initiatorType!=="fetch"&&e.initiatorType!=="xmlhttprequest"}).map(function(e){return e.name})}' +
  'function enDocumento(){return d&&d.querySelectorAll?Array.prototype.map.call(d.querySelectorAll("script[src],link[rel=stylesheet],link[rel~=icon]"),function(e){return e.src||e.href}):[]}' +
  'function urls(){var l=[w.location.href].concat(cargados(),enDocumento());return l.filter(function(u,i){return propia(u)&&l.indexOf(u)===i})}' +
  `function guardarTodo(){if(!c){return}c.open('${SW_CACHE}').then(function(k){urls().forEach(function(u){f.call(w,u,{cache:"no-cache"}).then(function(r){if(r.status===200&&r.type==="basic"){return k.put(u,r)}}).catch(function(){})})}).catch(function(){})}` +
  'guardarTodo();w.addEventListener("load",function(){w.setTimeout(guardarTodo,1500)});' +
  'w.addEventListener("pagehide",function(){if(activo){try{activo.postMessage({guardar:urls()})}catch(e){}}});' +
  'if(s){s.register("sw.js").then(function(){return s.ready}).then(function(r){activo=r.active}).catch(function(){})}})(window);\n';
