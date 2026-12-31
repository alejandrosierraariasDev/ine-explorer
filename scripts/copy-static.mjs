import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FAVICON_SVG } from '../dist/render.js';
import { RELACIONES_HTML } from '../dist/relaciones-page.js';
import { EXPLORADOR_HTML, EXPLORADOR_ORDEN, EXPLORADOR_SCRIPT } from '../dist/explorador-page.js';
import { GRAFICOS_DEMO_HTML, conRutaDemo } from '../dist/graficos-demo.js';
import { renderSerieDoc } from '../dist/serie-page.js';
import { renderContratoDoc } from '../dist/contrato-page.js';
import { COMPARAR } from '../dist/comparar-snapshot.js';
import { CRUCE_EJEMPLO, CRUCE_SOURCE } from '../dist/cruce-snapshot.js';
import { ficherosPares } from '../dist/cruce.js';
import { DISPERSION_SCRIPT } from '../dist/dispersion-view.js';
import { CLIENT_SCRIPT } from '../dist/relaciones-view.js';
import { HEAT_SCRIPT } from '../dist/heatmap-page.js';
import { PORTADA_IPC_SCRIPT } from '../dist/ipc-portada-page.js';
import { AREAS_SCRIPT } from '../dist/ocupados-page.js';
import { PIRAMIDE_SCRIPT_ESTATICO } from '../dist/piramide-page.js';
import { publicacionPortada } from '../dist/portada-estatica.js';
import { FICHA_IPC_PATH } from '../dist/ficha-ipc.js';
import { mcpGrabado, paroGrabado } from '../dist/grabado.js';
import { paresGrabados, piramideGrabadaDe } from '../dist/piramide-grabada.js';
import { TERRITORIOS } from '../dist/ocupados.js';
import { DISPERSION_FILTROS_SCRIPT } from '../dist/dispersion-filtros.js';
import { IPC_FILTROS_SCRIPT } from '../dist/ipc-filtros-page.js';
import { HEAT_PORTADA_SCRIPT } from '../dist/heatmap-portada-page.js';
import { PARO_PATHS } from '../dist/comparar.js';
import { VISTAS_DOCS } from '../dist/vistas-page.js';
import { SIN_CONEXION_PATH, SIN_CONEXION_SCRIPT, SW_SCRIPT } from '../dist/offline.js';
import { EXPLORE } from '../dist/fonts.js';
import { writeParo } from './paro-files.mjs';

// La web estática de dist lleva, además del documento, lo que hay en public/ (las fuentes autoalojadas en
// fonts/) y el icono que sirve la app: así la portada publicada bajo un subdirectorio encuentra sus recursos
// con la misma ruta relativa, y el link rel="icon" del documento responde 200.
// También la página «Relaciones» y su script, los mismos que sirve la app: leen data/ipc-variacion-anual.json.
cpSync('public', 'dist', { recursive: true });
// La portada publicada es la misma que sirve la app (diseño de FACT-30 y gráfico del IPC, que lee solo la consulta
// «serie»), generada con las respuestas grabadas del MCP del INE; fetch-ipc-data.mjs la rehace con INE_MCP_URL.
// Con la vuelta al ejemplo: el servidor estático responde a «graficos/demo» (sin extensión) con la portada.
const grabada = await publicacionPortada({ url: 'grabado:', fetcher: mcpGrabado() });
writeFileSync('dist/index.html', conRutaDemo(grabada.html));
// Ficha del IPC del Explorador (último dato y actualización), de la misma portada.
mkdirSync(dirname(`dist${FICHA_IPC_PATH}`), { recursive: true });
writeFileSync(`dist${FICHA_IPC_PATH}`, grabada.ficha);
writeFileSync('dist/favicon.svg', FAVICON_SVG);
// Service worker del uso sin conexión (FACT-95): el mismo que sirve la app.
writeFileSync('dist/sw.js', SW_SCRIPT);
// Respaldo de datos y registro del worker que pide siempre la cabecera de la portada (FACT-97): el mismo que sirve la app.
writeFileSync(`dist${SIN_CONEXION_PATH}`, SIN_CONEXION_SCRIPT);
// El script de la portada, con el respaldo de datos y el registro del worker: el mismo que sirve la app.
writeFileSync('dist/explore.js', EXPLORE);
writeFileSync('dist/relaciones.html', RELACIONES_HTML);
writeFileSync('dist/relaciones.js', CLIENT_SCRIPT);
// Página «Explorador» y su script: leen data/cruce/ (renta y paro), como la dispersión de «Relaciones».
writeFileSync('dist/explorador.html', EXPLORADOR_HTML);
writeFileSync('dist/explorador.js', EXPLORADOR_SCRIPT);
// Página propia de cada vista (FACT-94): ipc.html, dispersion.html, calor.html, areas.html y piramide.html, con sus scripts.
for (const [ruta, doc] of VISTAS_DOCS) writeFileSync(`dist${ruta}`, doc);
// Gráfico de ejemplo del sistema de gráficos (/graficos/demo): con y sin extensión, y como carpeta.
mkdirSync('dist/graficos/demo', { recursive: true });
writeFileSync('dist/graficos/demo.html', GRAFICOS_DEMO_HTML);
writeFileSync('dist/graficos/demo/index.html', GRAFICOS_DEMO_HTML);
writeFileSync('dist/relaciones-dispersion.js', DISPERSION_SCRIPT);
// Cuadrícula de calor de la tasa de paro: lee comparar/paro-ccaa.json en «Relaciones» y data/comparar/paro-ccaa.json en la
// portada (la misma consulta «comparar territorios», en sus dos direcciones publicadas), generada
// con las respuestas grabadas del MCP real del INE (tests/fixtures/epa-grabada); fetch-ipc-data.mjs la rehace con
// INE_MCP_URL. Si las respuestas no dan los 19 territorios, no se publica (nunca se inventa).
writeFileSync('dist/relaciones-calor.js', HEAT_SCRIPT);
// La misma cuadrícula en la portada (sección «Relaciones»; la carga explore.js).
writeFileSync('dist/relaciones-filtros.js', DISPERSION_FILTROS_SCRIPT);
writeFileSync('dist/ipc-filtros.js', IPC_FILTROS_SCRIPT);
writeFileSync('dist/heatmap-portada.js', HEAT_PORTADA_SCRIPT);
await paroGrabado().then(
  (comparar) => writeParo(PARO_PATHS, comparar),
  (e) => console.warn(`${PARO_PATHS.join(' y ')} no generados: ${e.message}`),
);
// Gráfico del IPC de la portada (lo carga explore.js): lee data/serie/ipc-general/espana.json, como la app.
writeFileSync('dist/ipc-portada.js', PORTADA_IPC_SCRIPT);
// Sección «Relaciones» de la portada (la carga ipc-portada.js): lee data/ocupados-sector/espana.json.
writeFileSync('dist/relaciones-areas.js', AREAS_SCRIPT);
// Pirámide de población de «Relaciones», de la portada y de piramide.html: lee data/piramide/espana.json y, al elegir
// otro territorio u otros años, data/piramide/<territorio>/<año1>-<año2>.json (la web estática no lee los parámetros de
// la consulta: su script pide estos ficheros fijos); data/piramide/<territorio>.json es la de sus años por defecto.
// Todas se calculan aquí con las respuestas grabadas del MCP real del INE (tests/fixtures/pob-anios): así cada
// territorio del selector y cada año que ofrece tienen su fichero.
writeFileSync('dist/relaciones-piramide.js', PIRAMIDE_SCRIPT_ESTATICO);
for (const { slug } of TERRITORIOS) {
  mkdirSync(`dist/data/piramide/${slug}`, { recursive: true });
  writeFileSync(`dist/data/piramide/${slug}.json`, `${JSON.stringify(await piramideGrabadaDe(slug), null, 2)}\n`);
  for (const anios of paresGrabados()) {
    writeFileSync(`dist/data/piramide/${slug}/${anios.join('-')}.json`, `${JSON.stringify(await piramideGrabadaDe(slug, anios))}\n`);
  }
}
// Documento de «serie»; sin datos descargados no lleva ejemplo (fetch-ipc-data.mjs lo reescribe con el real).
writeFileSync('dist/serie.html', renderSerieDoc([]));
// Contrato de las tres consultas, con el ejemplo precalculado de public/data/comparar (ya copiado a dist).
writeFileSync('dist/contrato.html', renderContratoDoc(COMPARAR, CRUCE_EJEMPLO));

// Pares del Explorador con datos publicados junto a la web (p. ej. IPC y ocupados totales, en los dos órdenes): sus
// periodos en común y la respuesta de «cruce» de cada año, los mismos ficheros que sirve la app. Los pares con renta o
// paro los escribe fetch-ipc-data.mjs con la descarga del INE.
for (const [ruta, valor] of ficherosPares(CRUCE_SOURCE, EXPLORADOR_ORDEN)) {
  mkdirSync(dirname(`dist${ruta}`), { recursive: true });
  writeFileSync(`dist${ruta}`, `${JSON.stringify(valor, null, 2)}\n`);
}
