import { mkdirSync, writeFileSync } from 'node:fs';
import { renderSerieDoc } from '../dist/serie-page.js';
import { serieOf } from '../dist/serie.js';
import { downloadIpc } from '../dist/ipc-data.js';
import { downloadParo, paroCompararOf } from '../dist/paro-data.js';
import { portadaPublicada } from '../dist/portada-estatica.js';

// Descarga la variación anual del IPC general del INE (por el MCP) y escribe el fichero propio junto a la web.
// Sin INE_MCP_URL no se escribe nada: el fichero nunca se inventa ni se escribe a mano (lo sirve la app en vivo).
// La consulta «serie» de la portada publicada queda entonces con su respuesta precalculada (public/data/serie, ya
// copiada a dist, como «comparar») y la de la tasa de paro, con la que copy-static.mjs genera de las respuestas
// grabadas del MCP del INE; con INE_MCP_URL las dos se sobrescriben con la descarga recién hecha.
const url = process.env.INE_MCP_URL;
if (!url) {
  console.warn('INE_MCP_URL no definida: no se genera dist/data/ipc-variacion-anual.json; dist/data/comparar/paro-ccaa.json queda con las respuestas grabadas');
} else {
  const records = await downloadIpc({ url });
  mkdirSync('dist/data', { recursive: true });
  writeFileSync('dist/data/ipc-variacion-anual.json', `${JSON.stringify(records, null, 2)}\n`);
  mkdirSync('dist/data/serie/ipc-general', { recursive: true });
  writeFileSync('dist/data/serie/ipc-general/espana.json', `${JSON.stringify(serieOf(records), null, 2)}\n`);
  writeFileSync('dist/serie.html', renderSerieDoc(records));
  console.log(`dist/data/ipc-variacion-anual.json: ${records.length} registros`);
  // La portada, con la misma descarga; si el INE no da las dos series, se queda la de las respuestas grabadas.
  await portadaPublicada({ url }).then(
    (html) => writeFileSync('dist/index.html', html),
    (e) => console.warn(`dist/index.html con las respuestas grabadas: ${e.message}`),
  );
  // «Comparar territorios» de la tasa de paro (EPA) con la misma descarga que hace la app; si falla, no se publica.
  await downloadParo({ url }).then(
    (records) => {
      mkdirSync('dist/data/comparar', { recursive: true });
      writeFileSync('dist/data/comparar/paro-ccaa.json', `${JSON.stringify(paroCompararOf(records), null, 2)}\n`);
      console.log(`dist/data/comparar/paro-ccaa.json: ${records.length} registros`);
    },
    (e) => console.warn(`dist/data/comparar/paro-ccaa.json no generado: ${e.message}`),
  );
}
