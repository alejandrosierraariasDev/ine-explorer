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
 *
 * Sin service worker (FACT-97: contexto no seguro, como la app abierta por `http://app:8080`, o workers bloqueados) la
 * portada sale sin red de la caché HTTP del navegador (`PORTADA_CACHE_CONTROL` en server.ts) y el respaldo de datos
 * guarda sus copias en `localStorage` si no hay `caches`.
 */
export const SW_PATH = '/sw.js';
export const SW_CACHE = 'ine-explorer-offline-v1';

/**
 * Lo que el worker guarda él mismo al activarse, relativo a su ámbito (la ruta base de la web): los documentos de la
 * portada, «Relaciones» y «Explorador», sus scripts y las fuentes. Así quedan guardados aunque la primera visita (que el worker
 * aún no controla) salga de la página antes de que esta termine de guardarlos.
 */
export const SW_PAGINAS = [
  './',
  'relaciones.html',
  'explorador.html',
  'explore.js',
  'relaciones.js',
  'explorador.js',
  'fonts/fraunces.woff2',
  'fonts/geist.woff2',
];

/**
 * Script del service worker. La instalación no pide nada a la red (solo `skipWaiting`): el navegador hace esperar a las
 * navegaciones mientras el worker se instala, y con una portada lenta (INE lento, caché corta) esa espera bloquearía
 * las recargas y el worker no llegaría a activarse. Al activarse toma el control de las páginas abiertas, para guardar
 * también lo que carguen después, y guarda por su cuenta `SW_PAGINAS` que aún no tenga (sin retrasar la activación).
 * Los mensajes `{ guardar: [urls] }` de la página guardan lo que cargó (con `waitUntil`, así se guarda aunque la página
 * se cierre enseguida). De la precarga y del mensaje solo descarga lo que aún no tiene guardado, una vez cada URL y sin
 * pasar por la caché HTTP (`no-store`): una descarga en curso de la portada también retiene la recarga de esa misma
 * URL. Lo ya guardado se renueva al navegar con el worker (red primero).
 * FACT-106: cuando sirve un documento (navegación) de su copia porque la red ha fallado, le pone al principio del
 * `<head>` la marca `MARCA_SIN_RED_HTML` con la fecha de la copia: así la página sabe que se ha abierto sin red aunque
 * el navegador no lo diga (`navigator.onLine`) y aunque no pida ningún dato. También la marca cuando sirve la copia porque
 * el servidor no la da (cualquier respuesta de error: la pasarela delante de la app sin la app detrás responde 404 o 5xx).
 */
export const MARCA_SIN_RED = 'ine-sin-conexion';
/** Marca que el worker pone al principio del `<head>` del documento que sirve de su copia porque la red ha fallado; `#` es la fecha (cabecera `date`) de esa copia. */
export const MARCA_SIN_RED_HTML = `<meta name="${MARCA_SIN_RED}" content="#">`;
export const SW_SCRIPT = `var CACHE='${SW_CACHE}';
function guardable(r){return r&&r.status===200&&r.type==='basic'}
function guardar(req,res){var c=res.clone();return caches.open(CACHE).then(function(k){return k.put(req,c)}).catch(function(){})}
function viaRed(req){return fetch(req,{cache:'no-cache'}).then(function(res){if(guardable(res)){guardar(req,res)}return res})}
function respaldo(req){return caches.match(req,{ignoreVary:true}).then(function(r){return r||caches.match(req,{ignoreSearch:true,ignoreVary:true})})}
function marcar(req,r){if(req.mode!=='navigate')return r;return r.text().then(function(t){var h=new Headers(r.headers);h.delete('content-length');return new Response(t.replace('<head>','<head>${MARCA_SIN_RED_HTML}'.replace('#',r.headers.get('date')||'')),{status:r.status,statusText:r.statusText,headers:h})})}
function responder(req){return viaRed(req).then(function(res){return res.ok?res:respaldo(req).then(function(r){return r?marcar(req,r):res})},function(e){return respaldo(req).then(function(r){if(r)return marcar(req,r);throw e})})}
function guardarUrl(u){var req=new Request(u);return fetch(req,{cache:'no-store'}).then(function(res){return guardable(res)?guardar(req,res):undefined}).catch(function(){})}
function nuevo(u){return caches.match(u).then(function(r){return r?undefined:guardarUrl(u)})}
function propia(u){try{return new URL(u).origin===self.location.origin}catch(e){return false}}
var PAGINAS=${JSON.stringify(SW_PAGINAS)};
function precargar(){return Promise.all(PAGINAS.map(function(p){return nuevo(new URL(p,self.registration.scope).href)}))}
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());precargar()});
self.addEventListener('fetch',function(e){var q=e.request,u=new URL(q.url);if(q.method!=='GET'||!q.destination||u.origin!==self.location.origin||u.pathname.slice(-7)==='/health')return;e.respondWith(responder(q))});
self.addEventListener('message',function(e){var l=e.data&&e.data.guardar;if(!Array.isArray(l))return;e.waitUntil(Promise.all(l.filter(function(u,i){return propia(u)&&l.indexOf(u)===i}).map(nuevo)))});
`;

/**
 * Respaldo de los datos en la página: envuelve `fetch` (una sola vez) para las peticiones GET del propio origen.
 * Con red, revalida con el servidor y guarda la respuesta 200 antes de entregarla; si la red falla, da la copia
 * guardada (de la misma URL o, si no hay, de la misma ruta).
 *
 * Sin `caches` (contexto no seguro: la app abierta por un nombre de host sin HTTPS, p. ej. `http://app:8080`, donde
 * tampoco hay service worker) guarda las copias en `localStorage` (cuerpo y cabeceras `content-type` y `date`, con la
 * clave `LOCAL_PREFIX` + URL y otra con la ruta sin consulta), y si la página se abre sin red pone el aviso con la fecha
 * del documento guardado por el navegador (`document.lastModified`). Sin ninguno de los dos no cambia nada.
 * Abierta sin red (con la marca del worker o con el aviso ya puesto), cualquier respuesta de datos que no sea 200 (la
 * pasarela delante de la app sin la app detrás responde 404 o 5xx) también da la copia guardada si la hay.
 * Al acabar de leerse el documento pone también el aviso si lo ha servido el worker de su copia (marca `MARCA_SIN_RED`,
 * con la fecha de esa copia) o si el navegador dice que no hay red (FACT-106: con o sin `caches`).
 */
export const LOCAL_PREFIX = 'ine-respaldo:';
/**
 * Sondeo de la red (FACT-106): si el documento no ha pasado por la red (`transferSize` 0 en la entrada de navegación: lo
 * ha dado la caché HTTP del navegador, como sin service worker) y no hay marca del worker, la página pide este recurso
 * pequeño sin caché; si la petición falla o no da el icono (respuesta de error: la pasarela delante de la app sin la app
 * detrás responde 404 o 5xx), no se llega a la app y pone el aviso. El icono lo publican siempre la app y la web estática.
 */
export const SONDEO = 'favicon.svg';
export const RESPALDO_SNIPPET =
  `(function(w){var f=w.fetch,c=w.caches,l=c?null:local();if(!f||!(c||l)||w.__respaldoIne){return}w.__respaldoIne=f;var C='${SW_CACHE}',P='${LOCAL_PREFIX}',L='ine-guardado';` +
  'function local(){try{return w.localStorage||null}catch(e){return null}}' +
  'function clave(i){var u=new URL(typeof i==="string"?i:i.url||String(i),w.location.href);return u.origin===w.location.origin?u.href:""}' +
  'function metodo(i,o){return String((o&&o.method)||i.method||"GET").toUpperCase()}' +
  'function fechas(){try{return JSON.parse(w.localStorage.getItem(L))||{}}catch(e){return{}}}' +
  'function anota(k){try{var m=fechas(),n=new Date().toISOString();m[k]=n;m[w.location.href]=n;w.localStorage.setItem(L,JSON.stringify(m))}catch(e){}}' +
  'function dia(i){var d=new Date(i);if(isNaN(d.getTime())){d=new Date()}return("0"+d.getDate()).slice(-2)+"/"+("0"+(d.getMonth()+1)).slice(-2)+"/"+d.getFullYear()}' +
  'function fecha(k){var m=fechas(),v=m[k]||m[w.location.href];if(!v){var t=Object.keys(m).map(function(x){return m[x]}).sort();v=t[t.length-1]}return v}' +
  'function aviso(i,ya){var d=w.document;if(!i||!d||!d.createElement){return}function pinta(){if(w.__avisoIne){return}var e=d.createElement("p"),m=d.querySelector("main"),b=d.body;if(!m&&!b){return}w.__avisoIne=1;e.id="aviso-sin-conexion";e.className="notice notice-offline";e.setAttribute("role","status");e.setAttribute("data-testid","notice-offline");' +
  'e.textContent="Sin conexi\u00f3n: mostrando datos guardados del "+dia(i);' +
  'if(e.style){e.style.cssText="box-sizing:border-box;max-width:100%;margin:0;padding:.75rem 1rem;background:var(--color-notice-bg,#24282C);color:var(--color-notice-text,#F0EEE9);border:0;border-bottom:1px solid var(--color-notice-border,#ffffff1a);font:inherit;font-size:.9375rem;line-height:1.4;overflow-wrap:anywhere;word-break:break-word"}' +
  'if(m){m.insertBefore(e,m.children[1]||null)}else{b.insertBefore(e,b.firstChild)}}' +
  'if(!ya&&d.readyState==="loading"){d.addEventListener("DOMContentLoaded",pinta)}else{pinta()}}' +
  'function ruta(k){return k.split("?")[0]}' +
  'function sacar(k){if(!l){return c.match(k).then(function(r){return r||c.match(k,{ignoreSearch:true})})}var v=l.getItem(P+k)||l.getItem(P+ruta(k)),o=v&&JSON.parse(v);return Promise.resolve(o?new w.Response(o.b,{headers:o.h}):undefined)}' +
  'function poner(k,x){if(!l){return c.open(C).then(function(s){return s.put(k,x)}).then(function(){anota(k)})}' +
  'return x.text().then(function(t){var h={};["content-type","date"].forEach(function(n){var v=x.headers.get(n);if(v){h[n]=v}});var v=JSON.stringify({b:t,h:h});l.setItem(P+k,v);l.setItem(P+ruta(k),v)})}' +
  'function cabecera(r){return r.headers&&r.headers.get&&r.headers.get("date")}' +
  'function copia(k,e){return sacar(k).then(function(r){if(r){aviso(fecha(k)||cabecera(r)||Date.now());return r}throw e})}' +
  'function guardar(k,r){var x=r.clone();return poner(k,x).then(function(){return r},function(){return r})}' +
  `function sinRed(){var d=w.document;return !!w.__avisoIne||!!(d&&d.querySelector&&d.querySelector('meta[name="${MARCA_SIN_RED}"]'))}` +
  'function caida(r){return r.status===502||r.status===504||sinRed()}' +
  'function deCache(){var p=w.performance,n=p&&p.getEntriesByType&&p.getEntriesByType("navigation")[0];return !!n&&n.transferSize===0}' +
  'function delDocumento(){var t=w.document.lastModified,x=new Date(t).getTime();return l||x<Date.now()-6e4?t:""}' +
  `function alCargar(){var d=w.document,a=function(t){aviso(fecha(w.location.href)||t||delDocumento(),1)},g=function(){var s=d.querySelector('meta[name="${MARCA_SIN_RED}"]'),t=s&&s.getAttribute("content");if(s||(w.navigator&&w.navigator.onLine===false)){a(t)}else if(deCache()){f.call(w,new URL("${SONDEO}",w.location.href).href,{cache:"no-store"}).then(function(r){if(!r.ok){a("")}},function(){a("")})}};if(d.readyState==="loading"){d.addEventListener("DOMContentLoaded",g)}else{g()}}` +
  'if(w.document&&w.document.querySelector){alCargar()}' +
  'w.fetch=function(i,o){var k=clave(i);if(!k||metodo(i,o)!=="GET"){return f.call(w,i,o)}' +
  'return f.call(w,i,Object.assign({cache:"no-cache"},o)).then(function(r){return r.status===200?guardar(k,r):caida(r)?copia(k,r).catch(function(){return r}):r},function(e){return copia(k,e)})}})(window);';

/** El respaldo como `<script>` en línea, al principio del `<head>`: corre antes que cualquier script que pida datos. */
export const RESPALDO_HEAD = `<script>${RESPALDO_SNIPPET}</script>`;

/**
 * Registro del worker, al final de los scripts de la portada, «Relaciones» y «Explorador»: ruta relativa para la web
 * publicada bajo un subdirectorio. Además la propia página guarda su documento y lo que ha cargado (salvo las
 * peticiones de datos, que guarda el respaldo) sin esperar al worker, al ejecutarse y otra vez tras la carga. La lista
 * sale de los recursos ya cargados y de los scripts y estilos del documento (un script puede ejecutarse antes de
 * constar como cargado). Las fuentes no las vuelve a pedir la página (sería una segunda descarga de cada una en cada
 * visita): las guarda el worker al activarse (`SW_PAGINAS`) y al pasar por él. Al salir de la página, si el worker ya está activo, le pide que lo guarde él: así se guarda
 * aunque se salga enseguida. Usa el `fetch` sin el envoltorio del respaldo, para no anotar fechas ni poner el aviso.
 */
export const REGISTRO_SNIPPET =
  `;(function(w){var c=w.caches,f=w.__respaldoIne||w.fetch,s=(w.navigator||{}).serviceWorker,d=w.document,activo;` +
  'function propia(u){return typeof u==="string"&&u.indexOf(w.location.origin+"/")===0}' +
  'function cargados(){return w.performance.getEntriesByType("resource").filter(function(e){return e.initiatorType!=="fetch"&&e.initiatorType!=="xmlhttprequest"}).map(function(e){return e.name})}' +
  'function enDocumento(){return d&&d.querySelectorAll?Array.prototype.map.call(d.querySelectorAll("script[src],link[rel=stylesheet],link[rel~=icon]"),function(e){return e.src||e.href}):[]}' +
  'function urls(){var l=[w.location.href].concat(cargados(),enDocumento());return l.filter(function(u,i){return propia(u)&&l.indexOf(u)===i})}' +
  'function noFuente(u){return!/\\.(woff2?|ttf|otf)(\\?|#|$)/i.test(u)}' +
  `function guardarTodo(){if(!c){return}c.open('${SW_CACHE}').then(function(k){urls().filter(noFuente).forEach(function(u){f.call(w,u,{cache:"no-cache"}).then(function(r){if(r.status===200&&r.type==="basic"){return k.put(u,r)}}).catch(function(){})})}).catch(function(){})}` +
  'guardarTodo();w.addEventListener("load",function(){w.setTimeout(guardarTodo,1500)});' +
  'w.addEventListener("pagehide",function(){if(activo){try{activo.postMessage({guardar:urls()})}catch(e){}}});' +
  'if(s){s.register("sw.js").then(function(){return s.ready}).then(function(r){activo=r.active}).catch(function(){})}})(window);\n';

/**
 * Script propio del uso sin conexión de la portada (FACT-97): el respaldo de datos y el registro del worker. Lo pide
 * la cabecera de la portada cuando no lleva explore.js (`SIN_CONEXION_TAG`; INE lento o caído, sin gráfico), para que
 * también entonces la portada registre el worker y quede guardada; con gráfico, explore.js ya trae lo mismo. Va como fichero y no en línea para no sumar bytes
 * al documento de la portada (presupuesto de 1,10 × la base); el worker lo guarda como cualquier otro script.
 */
export const SIN_CONEXION_PATH = '/sin-conexion.js';
export const SIN_CONEXION_SCRIPT = `${RESPALDO_SNIPPET}\n${REGISTRO_SNIPPET}`;
/** Sin `defer`: corre al leer la cabecera, antes que cualquier script de la página que pida datos. Ruta relativa a la portada. */
export const SIN_CONEXION_TAG = `<script src="${SIN_CONEXION_PATH.slice(1)}"></script>`;
