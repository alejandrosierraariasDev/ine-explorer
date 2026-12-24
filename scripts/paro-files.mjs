import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Escribe la respuesta de «comparar territorios» de la tasa de paro en cada dirección publicada (rutas de la web) bajo dist. */
export function writeParo(paths, comparar) {
  const body = `${JSON.stringify(comparar, null, 2)}\n`;
  for (const path of paths) {
    const file = `dist${path}`;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
}
