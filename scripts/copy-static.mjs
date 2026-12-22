import { copyFileSync, cpSync, writeFileSync } from 'node:fs';
import { FAVICON_SVG } from '../dist/render.js';
import { RELACIONES_HTML } from '../dist/relaciones-page.js';
import { renderSerieDoc } from '../dist/serie-page.js';
import { renderContratoDoc } from '../dist/contrato-page.js';
import { COMPARAR } from '../dist/comparar-snapshot.js';
import { CRUCE_EJEMPLO } from '../dist/cruce-snapshot.js';
import { CLIENT_SCRIPT } from '../dist/relaciones-view.js';
import { PORTADA_IPC_SCRIPT } from '../dist/ipc-portada-page.js';

// La web estática de dist lleva, además del documento, lo que hay en public/ (las fuentes autoalojadas en
// fonts/) y el icono que sirve la app: así la portada publicada bajo un subdirectorio encuentra sus recursos
// con la misma ruta relativa, y el link rel="icon" del documento responde 200.
// También la página «Relaciones» y su script, los mismos que sirve la app: leen data/ipc-variacion-anual.json.
copyFileSync('index.html', 'dist/index.html');
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/favicon.svg', FAVICON_SVG);
writeFileSync('dist/relaciones.html', RELACIONES_HTML);
writeFileSync('dist/relaciones.js', CLIENT_SCRIPT);
// Gráfico del IPC de la portada (lo carga explore.js): lee data/serie/ipc-general/espana.json, como la app.
writeFileSync('dist/ipc-portada.js', PORTADA_IPC_SCRIPT);
// Documento de «serie»; sin datos descargados no lleva ejemplo (fetch-ipc-data.mjs lo reescribe con el real).
writeFileSync('dist/serie.html', renderSerieDoc([]));
// Contrato de las tres consultas, con el ejemplo precalculado de public/data/comparar (ya copiado a dist).
writeFileSync('dist/contrato.html', renderContratoDoc(COMPARAR, CRUCE_EJEMPLO));
