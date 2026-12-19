import { copyFileSync, cpSync, writeFileSync } from 'node:fs';
import { FAVICON_SVG } from '../dist/render.js';

// La web estática de dist lleva, además del documento, lo que hay en public/ (las fuentes autoalojadas en
// fonts/) y el icono que sirve la app: así la portada publicada bajo un subdirectorio encuentra sus recursos
// con la misma ruta relativa, y el link rel="icon" del documento responde 200.
copyFileSync('index.html', 'dist/index.html');
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/favicon.svg', FAVICON_SVG);
