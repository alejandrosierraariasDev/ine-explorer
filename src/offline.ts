/**
 * Uso sin conexión (FACT-95). Un service worker propio, sin dependencias ni servicios de pago: responde primero con la red
 * y guarda cada respuesta buena del propio origen; si la red falla (o responde con error) sirve la última guardada. Así
 * la portada, «Relaciones» y «Explorador» abren sin red con los datos de la última visita con conexión. Con red, el
 * worker pide con `cache: 'no-cache'` para revalidar siempre con el servidor y no recibir copias viejas de la caché HTTP.
 */
export const SW_PATH = '/sw.js';
export const SW_CACHE = 'ine-explorer-offline-v1';

/** Script del service worker. Los mensajes `{ guardar: [urls] }` de la página guardan lo cargado antes de que el worker la controlara. */
export const SW_SCRIPT = `var CACHE='${SW_CACHE}';
function guardable(r){return r&&r.status===200&&r.type==='basic'}
function guardar(req,res){var c=res.clone();return caches.open(CACHE).then(function(k){return k.put(req,c)}).catch(function(){})}
function viaRed(req){return fetch(req,{cache:'no-cache'}).then(function(res){if(guardable(res)){guardar(req,res)}return res})}
function respaldo(req){return caches.match(req).then(function(r){return r||caches.match(req,{ignoreSearch:true})})}
function responder(req){return viaRed(req).then(function(res){return res.ok?res:respaldo(req).then(function(r){return r||res})},function(e){return respaldo(req).then(function(r){if(r)return r;throw e})})}
self.addEventListener('install',function(){self.skipWaiting()});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
self.addEventListener('fetch',function(e){var u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.slice(-7)==='/health')return;e.respondWith(responder(e.request))});
self.addEventListener('message',function(e){var l=e.data&&e.data.guardar;if(!Array.isArray(l))return;e.waitUntil(Promise.all(l.map(function(u){var req=new Request(u);return fetch(req,{cache:'reload'}).then(function(res){return guardable(res)?guardar(req,res):undefined}).catch(function(){})})))});
`;

/** Registro del worker, al final de los scripts de la portada, «Relaciones» y «Explorador»: ruta relativa para la web publicada bajo un subdirectorio. */
export const REGISTRO_SNIPPET =
  ";(function(){var s=navigator.serviceWorker;if(!s){return}" +
  'function enviar(r){if(r.active){r.active.postMessage({guardar:[location.href].concat(performance.getEntriesByType("resource").map(function(e){return e.name}).filter(function(n){return n.indexOf(location.origin)===0}))})}}' +
  's.register("sw.js").then(function(){return s.ready}).then(function(r){enviar(r);addEventListener("load",function(){setTimeout(function(){enviar(r)},1500)})}).catch(function(){})})();\n';
