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
 * El worker no toma el control de la página que lo registra (sin `clients.claim`): la primera visita va entera a la red.
 *
 * Sin service worker (FACT-97: contexto no seguro, como la app abierta por `http://app:8080`, o workers bloqueados) la
 * portada sale sin red de la caché HTTP del navegador (`PORTADA_CACHE_CONTROL` en server.ts) y el respaldo de datos
 * guarda sus copias en `localStorage` si no hay `caches`.
 */
export const SW_PATH = '/sw.js';
export const SW_CACHE = 'ine-explorer-offline-v1';

/**
 * Script del service worker. Los mensajes `{ guardar: [urls] }` de la página guardan lo cargado antes de que el worker la controlara.
 * Al instalarse no pide nada a la red: el navegador hace esperar a las navegaciones mientras el worker se instala, y con
 * una portada lenta (INE lento, caché corta) esa espera bloquearía las recargas. Del mensaje solo descarga lo que aún no
 * tiene guardado, una vez cada URL: una descarga en curso de la portada también retiene la recarga de esa misma URL. Lo
 * ya guardado se renueva al navegar con el worker (red primero).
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
function respaldo(req){return caches.match(req).then(function(r){return r||caches.match(req,{ignoreSearch:true})})}
function marcar(req,r){if(req.mode!=='navigate')return r;return r.text().then(function(t){var h=new Headers(r.headers);h.delete('content-length');return new Response(t.replace('<head>','<head>${MARCA_SIN_RED_HTML}'.replace('#',r.headers.get('date')||'')),{status:r.status,statusText:r.statusText,headers:h})})}
function responder(req){return viaRed(req).then(function(res){return res.ok?res:respaldo(req).then(function(r){return r?marcar(req,r):res})},function(e){return respaldo(req).then(function(r){if(r)return marcar(req,r);throw e})})}
function guardarUrl(u){var req=new Request(u);return fetch(req,{cache:'no-store'}).then(function(res){return guardable(res)?guardar(req,res):undefined}).catch(function(){})}
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('fetch',function(e){var q=e.request,u=new URL(q.url);if(q.method!=='GET'||!q.destination||u.origin!==self.location.origin||u.pathname.slice(-7)==='/health')return;e.respondWith(responder(q))});
function nuevo(u){return caches.match(u).then(function(r){return r?undefined:guardarUrl(u)})}
self.addEventListener('message',function(e){var l=e.data&&e.data.guardar;if(!Array.isArray(l))return;e.waitUntil(Promise.all(l.filter(function(u,i){return l.indexOf(u)===i}).map(nuevo)))});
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
  `(function(w){var f=w.fetch,c=w.caches,l=c?null:local();if(!f||!(c||l)||w.__respaldoIne){return}w.__respaldoIne=1;var C='${SW_CACHE}',P='${LOCAL_PREFIX}';` +
  'function local(){try{return w.localStorage||null}catch(e){return null}}' +
  'function clave(i){var u=new URL(typeof i==="string"?i:i.url||String(i),w.location.href);return u.origin===w.location.origin?u.href:""}' +
  'function metodo(i,o){return String((o&&o.method)||i.method||"GET").toUpperCase()}' +
  'function aviso(r){var d=w.document,m=d&&d.querySelector("main");if(!m||w.__avisoIne){return}w.__avisoIne=1;var h=r.headers&&r.headers.get&&r.headers.get("date"),f=new Date(h||Date.now());if(isNaN(f.getTime())){f=new Date()}' +
  'var p=d.createElement("p");p.className="notice notice-offline";p.setAttribute("role","status");p.setAttribute("data-testid","notice-offline");p.textContent="Sin conexión: mostrando datos guardados del "+f.toLocaleDateString("es-ES")+".";m.insertBefore(p,m.children[1]||null)}' +
  'function ruta(k){return k.split("?")[0]}' +
  'function sacar(k){if(!l){return c.match(k).then(function(r){return r||c.match(k,{ignoreSearch:true})})}var v=l.getItem(P+k)||l.getItem(P+ruta(k)),o=v&&JSON.parse(v);return Promise.resolve(o?new w.Response(o.b,{headers:o.h}):undefined)}' +
  'function poner(k,x){if(!l){return c.open(C).then(function(s){return s.put(k,x)})}' +
  'return x.text().then(function(t){var h={};["content-type","date"].forEach(function(n){var v=x.headers.get(n);if(v){h[n]=v}});var v=JSON.stringify({b:t,h:h});l.setItem(P+k,v);l.setItem(P+ruta(k),v)})}' +
  `function sinRed(){var d=w.document;return !!w.__avisoIne||!!(d&&d.querySelector('meta[name="${MARCA_SIN_RED}"]'))}` +
  'function caida(r){return r.status===502||r.status===504||sinRed()}' +
  'function copia(k,e){return sacar(k).then(function(r){if(r){aviso(r);return r}throw e})}' +
  'function guardar(k,r){var x=r.clone();return poner(k,x).then(function(){return r},function(){return r})}' +
  'function deCache(){var p=w.performance,n=p&&p.getEntriesByType&&p.getEntriesByType("navigation")[0];return !!n&&n.transferSize===0}' +
  `function alCargar(){var d=w.document,a=function(t){aviso({headers:{get:function(){return t||d.lastModified}}})},g=function(){var s=d.querySelector('meta[name="${MARCA_SIN_RED}"]'),t=s&&s.getAttribute("content");if(s||(w.navigator&&w.navigator.onLine===false)){a(t)}else if(deCache()){f.call(w,new URL("${SONDEO}",w.location.href).href,{cache:"no-store"}).then(function(r){if(!r.ok){a("")}},function(){a("")})}};if(d.readyState==="loading"){d.addEventListener("DOMContentLoaded",g)}else{g()}}` +
  'if(w.document){alCargar()}' +
  'w.fetch=function(i,o){var k=clave(i);if(!k||metodo(i,o)!=="GET"){return f.call(w,i,o)}' +
  'return f.call(w,i,Object.assign({cache:"no-cache"},o)).then(function(r){return r.status===200?guardar(k,r):caida(r)?copia(k,r).catch(function(){return r}):r},function(e){return copia(k,e)})}})(window);';

/** El respaldo como `<script>` en línea, al principio del `<head>`: corre antes que cualquier script que pida datos. */
export const RESPALDO_HEAD = `<script>${RESPALDO_SNIPPET}</script>`;

/** Registro del worker, al final de los scripts de la portada, «Relaciones» y «Explorador»: ruta relativa para la web publicada bajo un subdirectorio. Avisa al worker de lo cargado salvo las peticiones de datos (esas las guarda el respaldo de la página). */
export const REGISTRO_SNIPPET =
  ";(function(){var s=navigator.serviceWorker;if(!s){return}" +
  'function enviar(r){if(r.active){r.active.postMessage({guardar:[location.href,r.scope,new URL("relaciones.html",r.scope).href,new URL("explorador.html",r.scope).href].concat(performance.getEntriesByType("resource").filter(function(e){return e.name.indexOf(location.origin)===0&&e.initiatorType!=="fetch"&&e.initiatorType!=="xmlhttprequest"}).map(function(e){return e.name}))})}}' +
  's.register("sw.js").then(function(){return s.ready}).then(function(r){enviar(r);addEventListener("load",function(){setTimeout(function(){enviar(r)},1500)})}).catch(function(){})})();\n';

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
