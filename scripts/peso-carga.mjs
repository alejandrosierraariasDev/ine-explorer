// Mide el peso gzip de JS+CSS de la carga inicial de la portada (dist/index.html) y falla si supera 200 KB.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { evaluarPeso, recursosIniciales } from '../dist/peso-carga.js';

const dist = process.argv[2] ?? 'dist';
const { externos, enLinea } = recursosIniciales(readFileSync(join(dist, 'index.html'), 'utf8'));
const contenidos = [...enLinea.map((c) => Buffer.from(c)), ...externos.map((ruta) => readFileSync(join(dist, ruta)))];
const bytes = contenidos.reduce((suma, c) => suma + gzipSync(c, { level: 9 }).length, 0);
const veredicto = evaluarPeso(bytes);
console.log(veredicto.linea);
if (!veredicto.ok) {
  console.error(veredicto.mensaje);
  process.exit(1);
}
console.log(veredicto.mensaje);
