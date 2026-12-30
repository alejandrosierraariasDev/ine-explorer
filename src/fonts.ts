import { readFileSync } from 'node:fs';
import { REGISTRO_SNIPPET, RESPALDO_SNIPPET } from './offline.js';
import { FONT_FILES } from './render.js';

/**
 * Fuentes autoalojadas de la portada (Fraunces y Geist, licencia OFL): los ficheros de public/fonts, leídos una
 * sola vez al cargar el módulo y servidos desde el propio sitio en /fonts/<fichero>. La carpeta se busca junto al
 * código (un nivel por encima de src/ o de dist/), no en el directorio de trabajo. Solo se sirven los ficheros que
 * nombra la hoja de estilos: cualquier otra ruta bajo /fonts/ no existe.
 */
const DIR = new URL('../public/fonts/', import.meta.url);

export const FONTS: ReadonlyMap<string, Buffer> = new Map(
  Object.values(FONT_FILES).map((file) => [`/fonts/${file}`, readFileSync(new URL(file, DIR))]),
);

/** Selector de idioma (public/lang.js). */
export const LANG: string = readFileSync(new URL('../lang.js', DIR), 'utf8');
/**
 * Script del gráfico explorable (public/explore.js): ratón, toque y flechas sobre los años, con los valores de la tabla.
 * Se sirve (y se publica en dist) con el respaldo de datos delante y el registro del worker detrás (FACT-95), tomados
 * de offline.ts: así no hay una segunda copia de esos fragmentos que pueda quedar desfasada.
 */
export const EXPLORE: string =
  `${RESPALDO_SNIPPET}\n` + readFileSync(new URL('../explore.js', DIR), 'utf8') + REGISTRO_SNIPPET;

/** Ruta pública de la documentación del fichero de datos propio, en la misma carpeta que el fichero. */
export const DATA_README_PATH = '/data/README.md';

/** Documentación del formato del fichero de datos propio (public/data/README.md), servida junto a él. */
export const DATA_README: string = readFileSync(new URL('../data/README.md', DIR), 'utf8');
