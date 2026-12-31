/**
 * Portada publicada (la web estática de dist, servida en la ruta base de publicación). Es la misma portada que sirve
 * la app (src/server.ts: diseño de FACT-30 con el gráfico de IPC frente a salarios, fichas y pie, y el gráfico del
 * IPC que carga public/explore.js con la consulta «serie»), generada en la construcción con las respuestas del MCP.
 * Para publicarse bajo un subdirectorio, el icono va con ruta relativa, y la cabecera lleva además los enlaces del
 * esqueleto index.html a los documentos de las consultas.
 */
import type { McpOptions } from './mcp.js';
import { FAVICON_PATH, PAGES_LINK } from './render.js';
import { buildPage, htmlOf } from './server.js';
import { fichaBody } from './ficha-ipc.js';

/** Enlaces del esqueleto index.html a los documentos de «serie» y del contrato (mismas marcas). */
export const ENLACES_DOCS =
  '<a href="serie.html" data-testid="serie-doc-enlace">Consulta «serie»</a><a href="contrato.html" data-testid="enlace-contrato">Contrato de las consultas</a>';

const ICONO = `href="${FAVICON_PATH}"`;
const FIN_CABECERA = `${PAGES_LINK}</header>`;

/** Cuántas veces aparece `parte` en `texto`. */
const veces = (texto: string, parte: string): number => texto.split(parte).length - 1;

/**
 * Portada de la app → portada publicada: icono relativo y los enlaces a los documentos al final de la cabecera.
 * Si la portada no tiene un solo icono y una sola cabecera como los esperados, falla (no se publica a medias).
 */
export function portadaEstatica(portada: string): string {
  if (veces(portada, ICONO) !== 1 || veces(portada, FIN_CABECERA) !== 1) throw new Error('la portada no tiene el icono y la cabecera esperados');
  // Con función: el texto que se inserta va tal cual (sin interpretar «$&» ni similares).
  return portada.replace(ICONO, () => ICONO.replace('"/', '"')).replace(FIN_CABECERA, () => `${PAGES_LINK}${ENLACES_DOCS}</header>`);
}

/**
 * Portada publicada y ficha del IPC (`data/ipc-ficha.json`, la que lee el Explorador; `{}` si no la hay) con una
 * sola descarga del MCP de `opts`; falla si no hay gráfico (el INE no respondió).
 */
export async function publicacionPortada(opts: McpOptions, now: Date = new Date()): Promise<{ html: string; ficha: string }> {
  const page = await buildPage(opts, now);
  if (page.chart === '') throw new Error(`portada sin gráfico: ${page.phrase}`);
  const html = portadaEstatica(htmlOf(page).toString('utf8'));
  return { html, ficha: fichaBody(page.ficha) };
}

/** Portada publicada con los datos del MCP de `opts`; falla si no hay gráfico (el INE no respondió). */
export async function portadaPublicada(opts: McpOptions, now: Date = new Date()): Promise<string> {
  return (await publicacionPortada(opts, now)).html;
}
