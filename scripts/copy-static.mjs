import { copyFileSync, cpSync } from 'node:fs';

// La web estática de dist lleva, además del documento, lo que hay en public/ (las fuentes autoalojadas en
// fonts/): así la portada publicada bajo un subdirectorio encuentra sus fuentes con la misma ruta relativa.
copyFileSync('index.html', 'dist/index.html');
cpSync('public', 'dist', { recursive: true });
