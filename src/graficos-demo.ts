import { CHART_FUNCTIONS, CHART_STYLE } from './chart-interaccion.js';
import { EXPLORADOR_STYLE } from './explorador-page.js';
import { avisoExp, chartBaseExp, cifraExp, enFraseExp, escExp, fraseExp, fuerzaExp, pearsonExp, textoRExp, posExp, tablaDatosExp, type CruceExp, type FilaTablaExp } from './explorador-view.js';
import { FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';
import { scriptOf } from './relaciones-view.js';

/** Ruta del gráfico de ejemplo (un tercer gráfico, de barras, construido solo con el sistema compartido). */
export const GRAFICOS_DEMO_PATH = '/graficos/demo';

/**
 * Vuelta del ejemplo en la web estática: el servidor estático responde a las rutas que no son ficheros (como
 * «graficos/demo» sin extensión) con la portada, así que la portada lleva al ejemplo publicado, `graficos/demo.html`,
 * conservando la ruta base, la consulta y el fragmento.
 */
export const DEMO_REDIRECCION = `<script>(function(l){var m=l.pathname.match(/^(.*\\/graficos\\/demo)\\/?$/);if(m)l.replace(m[1]+'.html'+l.search+l.hash)})(location)</script>`;

/** Página `html` con la vuelta al ejemplo al principio de su `<head>`; falla si no tiene exactamente un `<head>`. */
export function conRutaDemo(html: string): string {
  if (html.split('<head>').length !== 2) throw new Error('la página no tiene un <head>');
  return html.replace('<head>', () => `<head>${DEMO_REDIRECCION}`);
}

/** Nombres de A y de B del ejemplo: los del par con datos propios (tasa de paro y renta neta media). */
export const DEMO_NOMBRES: readonly [string, string] = ['Tasa de paro', 'Renta neta media'];

/** Barras (SVG): una por territorio, con la altura de A; cada barra es un `chart-point` con sus valores de A y de B. */
export function graficoBarrasExp(filas: FilaTablaExp[], nombreA: string, nombreB: string): string {
  const max = Math.max(...filas.map((f) => f.a));
  const ancho = 520 / filas.length;
  const barras = filas
    .map((f, i) => {
      const alto = posExp(f.a, 0, max, 0, 260);
      return `<rect class="exp-barra" data-testid="chart-point" data-label="${escExp(f.etiqueta)}" data-a="${f.a}" data-b="${f.b}" x="${80 + i * ancho}" y="${300 - alto}" width="${Math.max(ancho - 4, 1)}" height="${alto}"/>`;
    })
    .join('');
  const eje = '<line class="exp-eje" x1="60" y1="300" x2="620" y2="300"/><line class="exp-eje" x1="60" y1="20" x2="60" y2="300"/>';
  return `<svg class="exp-svg" data-testid="explorador-grafico" viewBox="0 0 640 360" role="group" aria-label="Barras por territorio: ${escExp(nombreA)} (${escExp(nombreB)} en el cuadro de valores)">${eje}${barras}</svg>`;
}

/** Vista del gráfico de barras: solo piezas del sistema compartido (base, tabla de datos); sin código de interacción. */
export function vistaBarrasExp(c: CruceExp, nombreA: string, nombreB: string): string {
  const filas = c.territorios.map((t) => ({ etiqueta: t.nombre, a: t.valor_b, b: t.valor_a }));
  const r = pearsonExp(filas.map((f) => f.a), filas.map((f) => f.b));
  const conclusion = Number.isFinite(r) ? fraseExp(r, nombreA, nombreB) : '';
  return chartBaseExp('barras', `Barras por territorio: ${nombreA}`, graficoBarrasExp(filas, nombreA, nombreB), conclusion, tablaDatosExp('Territorio', filas, nombreA, nombreB));
}

/** Carga el último periodo en común del par con datos propios y pinta las barras en `salida`; si falla, avisa. */
export function montarDemo(salida: { innerHTML: string }, base: string, nombreA: string, nombreB: string): Promise<void> {
  const dir = `${base}data/cruce/renta-neta-media-persona/tasa-paro/`;
  const json = (u: string): Promise<unknown> => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
  return json(`${dir}periodos.json`)
    .then((l) => {
      const periodos = (l as { periodos: string[] }).periodos;
      return json(`${dir}${String(periodos[periodos.length - 1])}.json`);
    })
    .then((c) => {
      salida.innerHTML = vistaBarrasExp(c as CruceExp, nombreA, nombreB);
    })
    .catch(() => {
      salida.innerHTML = avisoExp('No se han podido cargar los datos del cruce.');
    });
}

/** Funciones del script de la página del ejemplo. */
const DEMO_FUNCTIONS = [escExp, cifraExp, posExp, avisoExp, pearsonExp, textoRExp, fuerzaExp, enFraseExp, fraseExp, chartBaseExp, tablaDatosExp, graficoBarrasExp, vistaBarrasExp, montarDemo, ...CHART_FUNCTIONS];

/**
 * Arranque: activa la interacción compartida y pinta. La ruta base de publicación es la de la página sin «graficos/demo»
 * (con o sin barra final), así los datos se piden igual desde la app que desde la web estática bajo un subdirectorio.
 */
const ARRANQUE = `var s=document.getElementById('demo-salida');activarChart(s);montarDemo(s,location.pathname.replace(/graficos\\/demo(\\/(index\\.html)?|\\.html)?$/,''),${JSON.stringify(DEMO_NOMBRES[0])},${JSON.stringify(DEMO_NOMBRES[1])});`;

/** Hoja del ejemplo: las barras usan el color de la primera serie. */
const DEMO_STYLE = '<style>.exp-barra{fill:var(--color-series-ipc);fill-opacity:.8}</style>';

/** Script de la página del ejemplo (en línea: así la página no depende de su ruta). */
export const GRAFICOS_DEMO_SCRIPT = scriptOf(DEMO_FUNCTIONS, ARRANQUE);

/** Página del gráfico de ejemplo. */
export const GRAFICOS_DEMO_HTML = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="Gráfico de ejemplo del sistema de componentes de gráficos"><meta name="theme-color" content="#121416"><link rel="icon" href="data:,">${TYPE_STYLE}<title>Gráfico de ejemplo · sistema de gráficos</title>${PAGE_STYLE}${EXPLORADOR_STYLE}${CHART_STYLE}${DEMO_STYLE}</head>
<body><main><section class="headline"><h1>Gráfico de ejemplo: barras por territorio</h1></section><section class="exp-card" aria-label="Gráfico de ejemplo"><div id="demo-salida"><div class="exp-cargando" aria-busy="true"><p class="exp-aviso">Cargando datos…</p></div></div></section></main>${FOOTER}<script>${GRAFICOS_DEMO_SCRIPT}</script></body>
</html>
`;
