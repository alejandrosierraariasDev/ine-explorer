import { mkdirSync, writeFileSync } from 'node:fs';
import { renderSerieDoc } from '../dist/serie-page.js';
import { renderContratoDoc } from '../dist/contrato-page.js';
import { compararOf } from '../dist/comparar.js';
import { serieOf } from '../dist/serie.js';
import { downloadIpc } from '../dist/ipc-data.js';

// Descarga la variación anual del IPC general del INE (por el MCP) y escribe el fichero propio junto a la web.
// Sin INE_MCP_URL no se escribe nada: el fichero nunca se inventa ni se escribe a mano (lo sirve la app en vivo).
const url = process.env.INE_MCP_URL;
if (!url) {
  console.warn('INE_MCP_URL no definida: no se genera dist/data/ipc-variacion-anual.json');
} else {
  const records = await downloadIpc({ url });
  mkdirSync('dist/data', { recursive: true });
  writeFileSync('dist/data/ipc-variacion-anual.json', `${JSON.stringify(records, null, 2)}\n`);
  mkdirSync('dist/data/serie/ipc-general', { recursive: true });
  writeFileSync('dist/data/serie/ipc-general/espana.json', `${JSON.stringify(serieOf(records), null, 2)}\n`);
  mkdirSync('dist/data/comparar', { recursive: true });
  writeFileSync('dist/data/comparar/ipc-general.json', `${JSON.stringify(compararOf(records), null, 2)}\n`);
  writeFileSync('dist/contrato.html', renderContratoDoc(records));
  writeFileSync('dist/serie.html', renderSerieDoc(records));
  console.log(`dist/data/ipc-variacion-anual.json: ${records.length} registros`);
}
