import { writeFileSync } from 'node:fs';
import { serieGrabada } from '../dist/grabado.js';

// Regenera la respuesta precalculada de «serie» (public/data/serie/ipc-general/espana.json) con las respuestas
// grabadas del MCP del INE: la variación anual calculada con el índice general grabado. Tras `npm run build`:
//   node scripts/serie-grabada.mjs
// tests/integration/serie-publicada.int.test.ts comprueba que el fichero versionado es exactamente esta salida.
writeFileSync('public/data/serie/ipc-general/espana.json', `${JSON.stringify(serieGrabada(), null, 2)}\n`);
