import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { renderSerieDoc } from '../dist/serie-page.js';
import { serieOf } from '../dist/serie.js';
import { downloadOcupados, downloadOcupadosTerritorio } from '../dist/ocupados-data.js';
import { comunidadDe, rutaOcupados, TERRITORIOS } from '../dist/ocupados.js';
import { downloadPiramide } from '../dist/piramide-data.js';
import { downloadIpc } from '../dist/ipc-data.js';
import { downloadParo, paroCompararOf } from '../dist/paro-data.js';
import { portadaPublicada } from '../dist/portada-estatica.js';
import { conRutaDemo } from '../dist/graficos-demo.js';
import { CRUCE_PERIODOS_PATH, CRUCE_RENTA_PARO_PATH, cruceAnioPath, cruceBody, cruceRentaParo, cruceRentaParoAnio, ficherosPares, periodosRentaParo, PARO, RENTA } from '../dist/cruce.js';
import { CRUCE_SOURCE } from '../dist/cruce-snapshot.js';
import { EXPLORADOR_ORDEN } from '../dist/explorador-page.js';
import { downloadRentaParo, downloadRentaParoParcial } from '../dist/renta-paro-data.js';
import { PARO_PATHS } from '../dist/comparar.js';
import { writeParo } from './paro-files.mjs';

// Descarga la variación anual del IPC general del INE (por el MCP) y escribe el fichero propio junto a la web.
// Sin INE_MCP_URL no se escribe nada: el fichero nunca se inventa ni se escribe a mano (lo sirve la app en vivo).
// La consulta «serie» de la portada publicada queda entonces con su respuesta precalculada (public/data/serie, ya
// copiada a dist, como «comparar») y la de la tasa de paro, con la que copy-static.mjs genera de las respuestas
// grabadas del MCP del INE; con INE_MCP_URL las dos se sobrescriben con la descarga recién hecha.
const url = process.env.INE_MCP_URL;
const rentaParo = `dist${CRUCE_RENTA_PARO_PATH}`;

/** Escribe `body` en dist`path`, creando su carpeta. */
function writeDist(path, body) {
  mkdirSync(dirname(`dist${path}`), { recursive: true });
  writeFileSync(`dist${path}`, body);
}

/**
 * Renta y paro (capa de datos, por el MCP), con una sola descarga y los mismos ficheros que sirve la app: la respuesta
 * de «cruce» del último año común, los años con las dos series (selector de año) y la respuesta de «cruce» de cada año.
 */
async function writeRentaParo() {
  const source = await downloadRentaParo({ url });
  const r = cruceRentaParo(source);
  if (!r.ok) throw new Error(r.error);
  writeDist(CRUCE_RENTA_PARO_PATH, cruceBody(r.value));
  const lista = periodosRentaParo(source).value;
  const { periodos } = lista;
  writeDist(CRUCE_PERIODOS_PATH, `${JSON.stringify(lista, null, 2)}`);
  for (const p of periodos) {
    const a = cruceRentaParoAnio(source, p);
    if (a.ok) writeDist(cruceAnioPath(p), cruceBody(a.value));
  }
  console.log(`${rentaParo}: ${r.value.total_territorios} territorios, ${r.value.periodo}; años del selector: ${periodos.join(', ')}`);
}

/**
 * Pares del Explorador con renta o paro (en los dos órdenes), con los datos publicados y la descarga parcial (la misma
 * que sirve la app para los pares: no exige los 19 territorios, solo usa los años y territorios con dato).
 */
async function writeParesRentaParo() {
  const source = await downloadRentaParoParcial({ url });
  const todos = { fecha_descarga: source.fecha_descarga, indicadores: { ...CRUCE_SOURCE.indicadores, ...source.indicadores } };
  for (const [ruta, valor] of ficherosPares(todos, EXPLORADOR_ORDEN)) {
    if (ruta.includes(`/${RENTA}/`) || ruta.includes(`/${PARO}/`)) writeDist(ruta, `${JSON.stringify(valor, null, 2)}\n`);
  }
}

if (!url) {
  console.warn(`INE_MCP_URL no definida: no se generan dist/data/ipc-variacion-anual.json ni ${rentaParo}; dist/comparar/paro-ccaa.json y dist/data/comparar/paro-ccaa.json quedan con las respuestas grabadas`);
} else {
  // Si la descarga falla no se escribe nada (nunca un dato inventado): la página lo dice en su aviso.
  await writeRentaParo().catch((e) => console.warn(`${rentaParo} no generado: ${e.message}`));
  await writeParesRentaParo().catch((e) => console.warn(`pares del Explorador con renta o paro no generados: ${e.message}`));
  const records = await downloadIpc({ url });
  mkdirSync('dist/data', { recursive: true });
  writeFileSync('dist/data/ipc-variacion-anual.json', `${JSON.stringify(records, null, 2)}\n`);
  mkdirSync('dist/data/serie/ipc-general', { recursive: true });
  writeFileSync('dist/data/serie/ipc-general/espana.json', `${JSON.stringify(serieOf(records), null, 2)}\n`);
  writeFileSync('dist/serie.html', renderSerieDoc(records));
  console.log(`dist/data/ipc-variacion-anual.json: ${records.length} registros`);
  // La portada, con la misma descarga; si el INE no da las dos series, se queda la de las respuestas grabadas.
  await portadaPublicada({ url }).then(
    (html) => writeFileSync('dist/index.html', conRutaDemo(html)),
    (e) => console.warn(`dist/index.html con las respuestas grabadas: ${e.message}`),
  );
  // «Comparar territorios» de la tasa de paro (EPA) con la misma descarga que hace la app; si falla, no se publica.
  await downloadParo({ url }).then(
    (records) => {
      writeParo(PARO_PATHS, paroCompararOf(records));
      console.log(`${PARO_PATHS.join(' y ')}: ${records.length} registros`);
    },
    (e) => console.warn(`${PARO_PATHS.join(' y ')} no generados: ${e.message}`),
  );
}

// Ocupados por sector (EPA) de la sección «Relaciones»: con INE_MCP_URL se sobrescribe la muestra grabada de public/data;
// si el INE no los da, se queda la muestra.
if (url) {
  await downloadOcupados({ url }).then(
    (ocupados) => {
      mkdirSync('dist/data/ocupados-sector', { recursive: true });
      writeFileSync('dist/data/ocupados-sector/espana.json', `${JSON.stringify(ocupados, null, 2)}\n`);
      console.log(`dist/data/ocupados-sector/espana.json: ${ocupados.datos.length} trimestres`);
    },
    (e) => console.warn(`dist/data/ocupados-sector/espana.json con la muestra grabada: ${e.message}`),
  );
}

// Ocupados por sector de cada comunidad autónoma (selector de territorio), con la misma descarga que hace la app; la
// que falle no se publica (la sección muestra entonces el aviso de la capa de datos).
if (url) {
  for (const { slug } of TERRITORIOS) {
    const comunidad = comunidadDe(slug);
    if (comunidad === undefined) continue;
    await downloadOcupadosTerritorio({ url }, comunidad).then(
      (ocupados) => writeDist(rutaOcupados(slug), `${JSON.stringify(ocupados, null, 2)}\n`),
      (e) => console.warn(`dist${rutaOcupados(slug)} no generado: ${e.message}`),
    );
  }
}

// Pirámide de población (ECP, España): con INE_MCP_URL se escribe la descarga; si el INE no la da, se queda la calculada
// por copy-static.mjs con las respuestas grabadas del MCP real (nunca se inventa).
if (url) {
  await downloadPiramide({ url }).then(
    (piramide) => {
      mkdirSync('dist/data/piramide', { recursive: true });
      writeFileSync('dist/data/piramide/espana.json', `${JSON.stringify(piramide, null, 2)}\n`);
      console.log(`dist/data/piramide/espana.json: ${piramide.grupos.length} grupos, ${piramide.anios.join(' y ')}`);
    },
    (e) => console.warn(`dist/data/piramide/espana.json no generado: ${e.message}`),
  );
}
