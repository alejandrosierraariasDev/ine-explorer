import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** Presupuesto de peso de la carga inicial de la portada: JS+CSS comprimidos con gzip, 1 KB = 1024 bytes. */
export const PRESUPUESTO_KB = 200;
export const BYTES_POR_KB = 1024;
export const PRESUPUESTO_BYTES = PRESUPUESTO_KB * BYTES_POR_KB;

export interface RecursosIniciales {
  /** Rutas locales (relativas a la carpeta publicada) de los scripts y hojas de estilo externos. */
  externos: string[];
  /** Contenido de los <script> y <style> en línea. */
  enLinea: string[];
}

const ETIQUETA = /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>|<link\b([^>]*)>/gi;
const BASE = /<base\b([^>]*)>/i;
const REMOTA = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

function atributo(atributos: string, nombre: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${nombre}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(atributos);
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
}

function esJs(atributos: string): boolean {
  const tipo = atributo(atributos, 'type');
  return tipo === undefined || /^(module|(text|application)\/(javascript|ecmascript))$/i.test(tipo);
}

/** Ruta de un fichero local a partir de una referencia del documento; undefined si es remota o vacía. */
export function rutaLocal(ref: string): string | undefined {
  const texto = ref.trim();
  const corte = texto.search(/[?#]/);
  const limpia = corte < 0 ? texto : texto.slice(0, corte);
  if (REMOTA.test(limpia)) return undefined;
  const ruta = limpia.replace(/^(?:\.\/|\/)+/, '');
  return ruta === '' ? undefined : ruta;
}

/** Carpeta de <base href> ('' si no hay o es la raíz); undefined si la base es remota. */
export function carpetaBase(html: string): string | undefined {
  const atributos = BASE.exec(html)?.[1];
  const href = atributos === undefined ? undefined : atributo(atributos, 'href');
  if (href === undefined) return '';
  const ruta = rutaLocal(href);
  if (ruta === undefined) return REMOTA.test(href.trim()) ? undefined : '';
  return ruta.slice(0, ruta.lastIndexOf('/') + 1);
}

/** Resuelve una referencia frente a la carpeta base: las absolutas (/x) no la usan. */
export function resolver(ref: string, base: string | undefined): string | undefined {
  const ruta = rutaLocal(ref);
  if (ruta === undefined || ref.trim().startsWith('/')) return ruta;
  return base === undefined ? undefined : base + ruta;
}

function referencia(etiqueta: string, atributos: string): string | undefined {
  if (etiqueta === 'link') {
    return /\bstylesheet\b/i.test(atributo(atributos, 'rel') ?? '') ? atributo(atributos, 'href') : undefined;
  }
  return etiqueta === 'script' ? atributo(atributos, 'src') : undefined;
}

function partes(m: RegExpMatchArray): { etiqueta: string; atributos: string; contenido: string } {
  return { etiqueta: (m[1] ?? 'link').toLowerCase(), atributos: String(m[2] ?? m[4]), contenido: m[3] ?? '' };
}

function clasificar(m: RegExpMatchArray, base: string | undefined, recursos: RecursosIniciales): void {
  const { etiqueta, atributos, contenido } = partes(m);
  if (etiqueta === 'script' && !esJs(atributos)) return;
  const ref = referencia(etiqueta, atributos);
  if (ref !== undefined) {
    const ruta = resolver(ref, base);
    if (ruta !== undefined) recursos.externos.push(ruta);
  } else if (contenido.trim() !== '') {
    recursos.enLinea.push(contenido);
  }
}

/** Recursos JS y CSS de la carga inicial del documento (los que se cargan al abrirlo, sin los dinámicos ni los remotos). */
export function recursosIniciales(html: string): RecursosIniciales {
  const recursos: RecursosIniciales = { externos: [], enLinea: [] };
  const base = carpetaBase(html);
  for (const m of html.matchAll(ETIQUETA)) clasificar(m, base, recursos);
  return recursos;
}

/** Peso en KB con una cifra decimal. */
export function formatoKb(bytes: number): string {
  return `${(bytes / BYTES_POR_KB).toFixed(1)} KB`;
}

export interface Veredicto {
  bytes: number;
  ok: boolean;
  linea: string;
  mensaje: string;
}

/** Línea de registro y veredicto: solo falla si el peso supera el presupuesto (200.0 KB exactos cumplen). */
export function evaluarPeso(bytes: number): Veredicto {
  const linea = `Peso comprimido de JS+CSS de la carga inicial de la portada: ${formatoKb(bytes)}`;
  const ok = bytes <= PRESUPUESTO_BYTES;
  const mensaje = ok
    ? `Dentro del presupuesto de peso de ${PRESUPUESTO_KB} KB`
    : `Se superó el presupuesto de peso de ${PRESUPUESTO_KB} KB: ${formatoKb(bytes)} medidos, ${formatoKb(bytes - PRESUPUESTO_BYTES)} de exceso`;
  return { bytes, ok, linea, mensaje };
}

/** Bytes gzip de un contenido. */
export function bytesGzip(contenido: string | Uint8Array): number {
  return gzipSync(contenido).length;
}

function leer(dist: string, ruta: string): Buffer {
  const fichero = join(dist, ruta);
  if (!existsSync(fichero)) throw new Error(`falta ${fichero}`);
  return readFileSync(fichero);
}

/** Suma el gzip de cada JS y CSS de la carga inicial de <dist>/index.html. */
export function medirCarga(dist: string): number {
  const { externos, enLinea } = recursosIniciales(String(leer(dist, 'index.html')));
  const contenidos = [...enLinea, ...externos.map((ruta) => leer(dist, ruta))];
  return contenidos.reduce((suma, c) => suma + bytesGzip(c), 0);
}

export interface Salida {
  log: (texto: string) => void;
  error: (texto: string) => void;
}

/** Paso de peso de la CI: escribe la cifra y devuelve el código de salida (1 si supera el presupuesto o no puede medir). */
export function pasoDePeso(dist: string, salida: Salida): number {
  let bytes: number;
  try {
    bytes = medirCarga(dist);
  } catch (e) {
    salida.error(`No se pudo medir el peso de la portada: ${(e as Error).message}`);
    return 1;
  }
  const veredicto = evaluarPeso(bytes);
  salida.log(veredicto.linea);
  (veredicto.ok ? salida.log : salida.error)(veredicto.mensaje);
  return veredicto.ok ? 0 : 1;
}
