// Paso de peso de la CI (npm run peso, tras npm run build): mide el gzip de JS+CSS de la carga inicial
// de la portada (<dist>/index.html) y sale con 1 si supera el presupuesto de 200 KB. No forma parte del build.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const modulo = new URL('../dist/peso-carga.js', import.meta.url);
if (!existsSync(fileURLToPath(modulo))) {
  console.error('No se pudo medir el peso de la portada: falta dist/peso-carga.js (ejecuta antes npm run build)');
  process.exit(1);
}
const { pasoDePeso } = await import(modulo.href);
process.exitCode = pasoDePeso(process.argv[2] ?? 'dist', console);
