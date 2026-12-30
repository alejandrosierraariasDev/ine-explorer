/**
 * Lógica de la sección «Relaciones» de la portada que corre en el navegador: lee la consulta «ocupados-sector»
 * (ocupados por sector de la EPA, España, miles de personas) y dibuja un gráfico de áreas apiladas con su leyenda, la
 * frase de conclusión, la fuente y la tabla. Con selector de territorio: España o una comunidad autónoma, cada una con su consulta. Nunca consulta al INE.
 *
 * Cada función es autocontenida (solo usa otras funciones de la lista que publica el script): lo que se prueba aquí es
 * lo que ejecuta el navegador (por eso solo importa tipos de otros módulos y `enRelaciones`, que el script también publica).
 */
import type { Doc, Nodo, Win } from './relaciones-view.js';
import { enRelaciones, type DocRelaciones, type MarcoRelaciones } from './relaciones-portada.js';
import { consulta, guardar, valido } from './ipc-filtros-page.js';

/** Un trimestre de la respuesta: el periodo (AAAA-Tn) y los ocupados de cada sector. */
export interface Fila {
  periodo: string;
  agricultura: number;
  industria: number;
  construccion: number;
  servicios: number;
}

/** Identificadores de los sectores, en el orden de apilado (de abajo arriba). */
export function ids(): Array<'agricultura' | 'industria' | 'construccion' | 'servicios'> {
  return ['agricultura', 'industria', 'construccion', 'servicios'];
}

/** Unidad con la que se muestran los valores: miles de personas o porcentaje del total. */
export type Unidad = 'miles' | 'pct';

/** Reparto de `pesos` en décimas enteras que suman exactamente 1000 (método del mayor resto); sin peso, todo a 0. */
export function repartir(pesos: number[]): number[] {
  const suma = pesos.reduce((a, p) => a + p, 0);
  if (suma <= 0) return pesos.map(() => 0);
  const exacto = pesos.map((p) => (p / suma) * 1000);
  const base = exacto.map((e) => Math.floor(e));
  const resto = 1000 - base.reduce((a, b) => a + b, 0);
  const orden = exacto.map((e, i) => i).sort((a, b) => (exacto[b] as number) - Math.floor(exacto[b] as number) - ((exacto[a] as number) - Math.floor(exacto[a] as number)));
  orden.slice(0, resto).forEach((i) => {
    base[i] = (base[i] as number) + 1;
  });
  return base;
}

/** Fila con los valores en la unidad elegida; los sectores ocultos valen 0 y en % los visibles suman 100 (1 decimal). */
export function vistaFila(r: Fila, unidad: Unidad, ocultos: string[]): Fila {
  const visibles = ids().filter((id) => !ocultos.includes(id));
  const pesos = unidad === 'pct' ? repartir(visibles.map((id) => r[id])).map((d) => d / 10) : visibles.map((id) => r[id]);
  const out: Fila = { periodo: r.periodo, agricultura: 0, industria: 0, construccion: 0, servicios: 0 };
  visibles.forEach((id, k) => {
    out[id] = pesos[k] as number;
  });
  return out;
}

/** Filas en la unidad elegida y sin los sectores ocultos (a 0). */
export function vista(filas: Fila[], unidad: Unidad, ocultos: string[]): Fila[] {
  return filas.map((r) => vistaFila(r, unidad, ocultos));
}

/** Valor con su unidad: «780,3» en miles, «3,5 %» en porcentaje; un sector oculto, un guion. */
export function valorTexto(v: number, unidad: Unidad, oculto: boolean): string {
  if (oculto) return '–';
  return unidad === 'pct' ? `${v.toFixed(1).replace('.', ',')} %` : cifra(v);
}

/** Nombre de la unidad tal como lo ve la persona. */
export function unidadNombre(unidad: Unidad): string {
  return unidad === 'pct' ? '% del total' : 'miles de personas';
}

/** Control de la unidad: dos opciones (radio) con la elegida marcada. */
export function controlHtml(unidad: Unidad): string {
  const opcion = (u: Unidad): string => `<button type="button" role="radio" class="oc-opcion" data-unidad="${u}" data-testid="unidad-opcion-${u === 'pct' ? 'porcentaje' : 'miles'}" aria-checked="${String(u === unidad)}">${unidadNombre(u)}</button>`;
  return `<div data-testid="selector-unidad"><div class="oc-control" role="radiogroup" aria-label="Unidad de los valores" data-testid="control-unidad">${opcion('miles')}${opcion('pct')}</div></div>`;
}

/** Quita `id` de la lista de ocultos si está, o lo añade si no. */
export function alternar(ocultos: string[], id: string): string[] {
  return ocultos.includes(id) ? ocultos.filter((o) => o !== id) : [...ocultos, id];
}

/** ¿Es una fila con un trimestre AAAA-Tn y los 4 valores numéricos? */
export function esFila(r: unknown): r is Fila {
  if (typeof r !== 'object' || r === null) return false;
  const o = r as Record<string, unknown>;
  return typeof o.periodo === 'string' && /^\d{4}-T[1-4]$/.test(o.periodo) && ids().every((id) => Number.isFinite(o[id]));
}

/** Respuesta de la consulta → filas del trimestre más antiguo al más reciente; lanza si no hay ninguna. */
export function filasDe(data: unknown): Fila[] {
  const list = (data as { datos?: unknown } | null)?.datos;
  if (!Array.isArray(list)) throw new Error('El fichero de datos no es una lista');
  const out = list.filter(esFila).sort((a, b) => a.periodo.localeCompare(b.periodo));
  if (out.length === 0) throw new Error('El fichero de datos no trae trimestres');
  return out;
}

/** Coordenada con un decimal como mucho y sin «.0» sobrante. */
export function n1(v: number): string {
  return String(Number(v.toFixed(1)));
}

/** Marcas del eje Y: de 0 a un múltiplo «redondo» (1, 2 o 5 por una potencia de 10) que cubre `max`, en unas 5 divisiones. */
export function ticksY(max: number): number[] {
  const raw = max / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const paso = ([1, 2, 5, 10].find((s) => s * pow >= raw) as number) * pow;
  return Array.from({ length: Math.ceil(max / paso) + 1 }, (_, i) => i * paso);
}

/** Aviso de último dato bueno: la última actualización falló (cabecera de estado, JSON) y se muestran los datos anteriores. */
export function avisoUltimo(estado: unknown): string {
  let s = null as { fallo?: unknown; ultima_descarga?: unknown } | null;
  try {
    s = JSON.parse(String(estado)) as typeof s;
  } catch {
    /* no es JSON: sin aviso */
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s?.ultima_descarga));
  if (s?.fallo !== true || m === null) return '';
  return avisoHtml(`Mostrando el último dato disponible del ${String(m[3])}/${String(m[2])}/${String(m[1])}: no se pudo actualizar desde el INE`, 'relaciones-aviso-ultimo-dato');
}

/** «2026-T3» → «T3 2026». */
export function trimestre(periodo: string): string {
  return `${periodo.slice(5)} ${periodo.slice(0, 4)}`;
}

/** Texto de una marca del eje horizontal: «2026-T3» → «2026T3». */
export function trimestreEje(periodo: string): string {
  return `${periodo.slice(0, 4)}${periodo.slice(5)}`;
}

/** Cifra con coma decimal (la del fichero, sin redondear). */
export function cifra(v: number): string {
  return String(v).replace('.', ',');
}

/** Total de ocupados de una fila, en miles de personas. */
export function total(r: Fila): number {
  return ids().reduce((suma, id) => suma + r[id], 0);
}

/** Peso de los servicios en el total de ocupados de una fila, con un decimal y coma: «76,2 %». */
export function pesoServicios(r: Fila): string {
  return `${(Math.round((r.servicios / total(r)) * 1000) / 10).toFixed(1).replace('.', ',')} %`;
}

/** Frase de conclusión: el peso de los servicios en el último trimestre. */
export function conclusionAreas(filas: Fila[]): string {
  const last = filas[filas.length - 1] as Fila;
  return `En el ${trimestre(last.periodo)}, los servicios concentran el ${pesoServicios(last)} de los ocupados en España.`;
}

/** Acumulados por sector: para cada sector (de abajo arriba), el límite superior de su área en cada fila. */
export function apilar(filas: Fila[]): number[][] {
  const pilas: number[][] = [];
  ids().forEach((id, k) => {
    pilas.push(filas.map((r, i) => (pilas[k - 1]?.[i] ?? 0) + r[id]));
  });
  return pilas;
}

/** Geometría del gráfico para `w` px: 1 unidad del SVG es 1 px; a la derecha, sitio para el nombre de cada área si cabe. */
export function marco(w: number): { w: number; h: number; l: number; r: number; t: number; b: number; nombres: boolean } {
  const nombres = w >= 520;
  return { w, h: Math.round(Math.min(360, Math.max(240, w * 0.55))), l: 56, r: nombres ? 104 : 8, t: 16, b: 32, nombres };
}

/** Texto del eje Y: «5.000». */
export function milesTexto(v: number): string {
  const s = String(v);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += '.';
    out += s.charAt(i);
  }
  return out;
}

/** Índices con etiqueta en el eje X: uno de cada `salto` trimestres, para que no se pisen (≥ `minimo` px; 52 en horizontal). */
export function etiquetasX(n: number, anchoInterior: number, minimo = 52): number[] {
  const salto = Math.max(1, Math.ceil(minimo / (anchoInterior / Math.max(1, n - 1))));
  return Array.from({ length: n }, (_, i) => i).filter((i) => i % salto === 0);
}

/** Marcas del eje Y: de 0 a 100 en %, o las «redondas» que cubren la pila más alta en miles. */
export function ticksDe(unidad: Unidad, techo: number[]): number[] {
  return unidad === 'pct' ? [0, 20, 40, 60, 80, 100] : ticksY(Math.max(1, ...techo));
}

/** Texto de una marca del eje Y: «60 %» o «5.000». */
export function etiquetaY(t: number, unidad: Unidad): string {
  return unidad === 'pct' ? `${t} %` : milesTexto(t);
}

/** SVG de áreas apiladas, una marca por sector, con sus nombres junto al último trimestre si hay sitio. */
export function graficoAreas(filas: Fila[], ancho: number, nombres: string[], unidad: Unidad = 'miles', ocultos: string[] = Array.of<string>()): string {
  const f = marco(ancho > 0 ? ancho : 640);
  const datos = vista(filas, unidad, ocultos);
  const cols = datos.length === 1 ? [datos[0] as Fila, datos[0] as Fila] : datos;
  const pilas = apilar(cols);
  const ticks = ticksDe(unidad, pilas[3] as number[]);
  const max = ticks[ticks.length - 1] as number;
  const interior = f.w - f.l - f.r;
  const x = (i: number): number => f.l + (i * interior) / (cols.length - 1);
  const y = (v: number): number => f.t + (1 - v / max) * (f.h - f.t - f.b);
  const pts = (arriba: number[]): string => arriba.map((v, i) => `${n1(x(i))},${n1(y(v))}`).join(' L');
  const area = (k: number): string => {
    if (ocultos.includes(ids()[k] as string)) return '';
    const abajo = k === 0 ? cols.map(() => 0) : (pilas[k - 1] as number[]);
    const vuelta = abajo.map((v, i) => `${n1(x(i))},${n1(y(v))}`).reverse().join(' L');
    return `<g class="oc-g oc-g-${ids()[k]}" data-sector-id="${ids()[k]}" data-testid="grafico-ocupados-area-${ids()[k]}"><g data-testid="area-${ids()[k]}"><path class="oc-area oc-area-${ids()[k]}" data-testid="relaciones-area" data-sector="${nombres[k]}" d="M${pts(pilas[k] as number[])} L${vuelta} Z"></path></g></g>`;
  };
  const rejilla = ticks
    .map((t) => `<line class="oc-grid" x1="${f.l}" x2="${f.w - f.r}" y1="${n1(y(t))}" y2="${n1(y(t))}"/><text class="oc-axis oc-axis-y" data-testid="eje-y-etiqueta" x="${f.l - 8}" y="${n1(y(t))}">${etiquetaY(t, unidad)}</text>`)
    .join('');
  // Rectas, cada etiqueta («2022T1», ~46 px) necesita 64 px para no pegarse a la siguiente. Si no caben todas rectas
  // pero sí todas giradas (28 px: el alto de línea girado, ~17 px, y un hueco de más de 8 px), se giran; si tampoco, quedan rectas y se aclaran.
  const horizontal = etiquetasX(cols.length, interior, 64);
  const vertical = horizontal.length < cols.length && etiquetasX(cols.length, interior, 28).length === cols.length;
  // Alto que se añade debajo con las etiquetas giradas: cabe «2022T1» en vertical.
  const extra = vertical ? 32 : 0;
  const texto = (i: number): string => {
    const xi = n1(x(i));
    const yi = f.h - f.b + (vertical ? 8 : 24);
    const giro = vertical ? ` oc-axis-xv" transform="rotate(-90 ${xi} ${yi})` : '';
    return `<text class="oc-axis oc-axis-x${giro}" data-testid="chart-x-tick" x="${xi}" y="${yi}">${trimestreEje((cols[i] as Fila).periodo)}</text>`;
  };
  const ejeX = (vertical ? cols.map((_, i) => i) : horizontal)
    .map((i) => `<g data-testid="eje-x-etiqueta"><g data-testid="grafico-ocupados-eje-trimestre"><g data-testid="eje-x-trimestre">${texto(i)}</g></g></g>`)
    .join('');
  const medio = (k: number): number => ((pilas[k] as number[])[cols.length - 1] as number) / 2 + (k === 0 ? 0 : ((pilas[k - 1] as number[])[cols.length - 1] as number) / 2);
  const nombresSvg = f.nombres ? nombres.map((n, k) => (ocultos.includes(ids()[k] as string) ? '' : `<text class="oc-nombre" x="${n1(f.w - f.r + 8)}" y="${n1(y(medio(k)))}">${n}</text>`)).join('') : '';
  return `<svg class="oc-svg" viewBox="0 0 ${f.w} ${f.h + extra}" width="${f.w}" height="${f.h + extra}" role="img" tabindex="0" aria-label="Ocupados por sector en España por trimestre, en ${unidad === 'pct' ? 'porcentaje del total' : 'miles de personas'}, áreas apiladas" aria-describedby="oc-frase">${ejeX}${rejilla}${[0, 1, 2, 3].map(area).join('')}<line class="oc-guia" x1="0" x2="0" y1="${f.t}" y2="${f.h - f.b}" visibility="hidden"/>${nombresSvg}</svg>`;
}

/** El SVG del gráfico con la clase que lo anima al aparecer (solo los cambios de la persona y la aparición se animan). */
export function conAnimacion(svg: string, animar: boolean): string {
  // La clase va una vez si se anima y ninguna si no.
  return svg.replace('<svg class="oc-svg"', `<svg class="oc-svg${' oc-anim'.repeat(Number(animar))}"`);
}

/** Leyenda: una entrada por sector con el nombre visible. */
export function leyendaHtml(nombres: string[], ocultos: string[] = Array.of<string>()): string {
  return nombres.map((n, k) => `<li data-sector-id="${ids()[k]}" data-testid="grafico-ocupados-leyenda-${ids()[k]}"><span class="oc-ley" data-testid="relaciones-leyenda-entrada"><span class="oc-ley-in" data-testid="sector-conmutador"><button type="button" class="oc-ley-boton" data-boton="${ids()[k]}" data-testid="leyenda-entrada-${ids()[k]}" aria-pressed="${String(!ocultos.includes(ids()[k] as string))}"><span class="oc-muestra oc-muestra-${ids()[k]}" aria-hidden="true"></span>${n}</button></span></span></li>`).join('');
}

/** Celda de cabecera de un sector. */
export function celdaCabecera(n: string): string {
  return `<th scope="col">${n}</th>`;
}

/** Celda con la cifra de un sector. */
export function celda(v: number, id: string, unidad: Unidad = 'miles', oculto = false): string {
  return `<td data-testid="tabla-celda-${id}">${valorTexto(v, unidad, oculto)}</td>`;
}

/** Fila de la tabla: el trimestre y la cifra de cada sector. */
export function filaTabla(r: Fila, unidad: Unidad = 'miles', ocultos: string[] = Array.of<string>()): string {
  const celdas = ids()
    .map((id) => celda(r[id], id, unidad, ocultos.includes(id)))
    .join('');
  return `<tr data-periodo="${r.periodo}"><th scope="row">${trimestre(r.periodo)}</th>${celdas}</tr>`;
}

/** Tabla de datos: una fila por trimestre y una columna por sector. */
export function tablaAreas(filas: Fila[], nombres: string[], unidad: Unidad = 'miles', ocultos: string[] = Array.of<string>()): string {
  const cabecera = `<tr><th scope="col">Trimestre</th>${nombres.map(celdaCabecera).join('')}</tr>`;
  const cuerpo = vista(filas, unidad, ocultos).map((r) => filaTabla(r, unidad, ocultos)).join('');
  return `<table data-testid="ocupados-tabla"><caption>Ocupados por sector y trimestre, España (${unidadNombre(unidad)})</caption><thead>${cabecera}</thead><tbody>${cuerpo}</tbody></table>`;
}

/** Dirección de la fuente: la que trae la respuesta si es del INE; si no, la web del INE. */
export function enlaceFuente(data: unknown): string {
  const url = (data as { fuente_url?: unknown } | null)?.fuente_url;
  return typeof url === 'string' && url.startsWith('https://www.ine.es/') ? url : 'https://www.ine.es/';
}

/** Fuente: cita la EPA del INE con el enlace a su tabla. */
export function fuenteHtml(data: unknown): string {
  return `<p class="oc-fuente" data-testid="ocupados-fuente">Fuente: <a href="${enlaceFuente(data)}">INE – Encuesta de Población Activa (EPA)</a>. Ocupados por sector, España, un dato por trimestre.</p>`;
}

/** Aviso de la capa de datos (sin datos, o último dato bueno si la última actualización falló). */
export function avisoHtml(texto: string, id: string): string {
  return `<p class="notice oc-aviso" role="status" data-testid="${id}">${texto}</p>`;
}

/** Cuerpo de la sección con datos: frase, gráfico (con su leyenda y el sitio del detalle), fuente y tabla. */
export function cuerpoHtml(filas: Fila[], data: unknown, nombres: string[], estado: unknown): string {
  return (
    `<div data-testid="grafico-ocupados-conclusion"><div data-testid="conclusion-ocupados-sector"><div data-testid="conclusion-relaciones"><p class="oc-conclusion" id="oc-frase" data-testid="ocupados-conclusion">${conclusionAreas(filas)}</p></div></div></div>${avisoUltimo(estado)}` +
    `<div class="oc-wrap" id="oc-wrap" data-testid="grafico-ocupados">${controlHtml('miles')}<div class="oc-zona" data-testid="grafico-ocupados-sector"><div class="oc-chart" data-testid="chart"><div class="oc-arrastre" id="oc-arrastre" data-testid="grafico-relaciones"><div class="oc-grafico" id="oc-grafico" data-testid="relaciones-areas-grafico"></div>` +
    `<div class="oc-pista" id="oc-pista" data-testid="tramo-zona" aria-hidden="true"><div class="oc-pista-in" data-testid="range-brush"><span class="oc-pista-sel" id="oc-pista-sel"></span></div></div></div>` +
    `<p class="oc-pista-texto">Arrastra sobre el gráfico para elegir un tramo de trimestres, o usa «Desde» y «Hasta».</p></div>` +
    `<div class="oc-detalle" id="oc-detalle" role="status" data-testid="grafico-ocupados-detalle" hidden></div></div>` +
    `<div data-testid="leyenda-relaciones"><ul class="oc-leyenda" aria-label="Leyenda: sectores" data-testid="leyenda-ocupados-sector">${leyendaHtml(nombres)}</ul></div></div>` +
    `${tramoHtml(filas)}<div data-testid="grafico-ocupados-fuente"><div data-testid="fuente-ocupados-sector"><div data-testid="fuente-relaciones">${fuenteHtml(data)}</div></div></div><div data-testid="tabla-relaciones"><div class="oc-tabla" role="region" aria-label="Tabla de ocupados por sector" tabindex="0" data-testid="grafico-ocupados-tabla"><div id="oc-tabla-datos" data-testid="tabla-ocupados-sector">${tablaAreas(filas, nombres)}</div></div></div>`
  );
}

/** Lo que la portada añade: la hoja (cabecera) y el marco de la sección (se rellena al llegar la respuesta). */
export interface PiezasAreas {
  readonly estilo: string;
  /** El bloque de los ocupados, con `<!--cuerpo-->` donde van los datos o el aviso. */
  readonly marco: string;
  readonly nombres: string[];
  /** La sección «Relaciones» común de la portada, donde va el bloque (src/relaciones-portada.ts). */
  readonly seccion: MarcoRelaciones;
  /** España y las comunidades autónomas del selector de territorio (sin ellas, no hay selector). */
  readonly territorios?: Territorio[];
}

/** Una opción del selector de territorio: su nombre y el trozo de la ruta de su consulta (`espana`, `andalucia`…). */
export interface Territorio {
  nombre: string;
  slug: string;
}

/** La ventana: además de oír el cambio de tamaño, guarda el estado de la respuesta de «ocupados-sector» y da el reloj. */
export interface WinAreas extends Win {
  ocupadosEstado?: string | null;
  location?: { search: string };
  history?: unknown;
  setTimeout?(handler: () => void, ms: number): unknown;
}

/** Un elemento donde se puede insertar HTML: al final de su contenido o justo antes de él. */
export interface Hueco {
  insertAdjacentHTML(position: 'beforeend' | 'beforebegin', html: string): void;
}

/** Lo que se usa del documento: buscar por id, la cabecera, <main> y la sección del IPC (#ipc). */
export interface DocAreas extends Doc, DocRelaciones {
  head: DocRelaciones['head'] & { insertAdjacentHTML(position: 'beforeend', html: string): void };
  querySelector(selector: string): Hueco | null;
}

/** Total de una fila tal como se presenta: la suma de sus 4 sectores, sin restos de coma flotante. */
export function totalCifra(r: Fila): string {
  return cifra(Number(total(r).toFixed(3)));
}

/** Detalle de un trimestre: su nombre, una fila por sector (con la misma cifra que la tabla) y la del total. */
export function detalleHtml(raw: Fila, nombres: string[], unidad: Unidad = 'miles', ocultos: string[] = Array.of<string>()): string {
  const r = vistaFila(raw, unidad, ocultos);
  const filas = ids()
    .map((id, k) => `<div class="oc-det-fila" data-testid="grafico-ocupados-detalle-fila-sector"><span class="oc-det-nombre"><span class="oc-muestra oc-muestra-${id}" aria-hidden="true"></span>${nombres[k]}</span><span class="oc-det-valor" data-testid="grafico-ocupados-detalle-valor-${id}"><span data-testid="detalle-valor-${id}">${valorTexto(r[id], unidad, ocultos.includes(id))}</span></span></div>`)
    .join('');
  const suma = `<div class="oc-det-fila oc-det-total" data-testid="grafico-ocupados-detalle-fila-total"><span>Total</span><span class="oc-det-valor" data-testid="grafico-ocupados-detalle-valor-total">${unidad === 'pct' ? valorTexto(Number(total(r).toFixed(1)), unidad, false) : totalCifra(r)}</span></div>`;
  return `<div data-testid="detalle-trimestre"><div class="oc-det-tit" data-testid="grafico-ocupados-detalle-trimestre">${trimestre(r.periodo)}</div>${filas}${suma}</div>`;
}

/** Posición x (unidades del SVG) del trimestre `i` de `n` en un gráfico de ancho `w`. */
export function xDe(i: number, n: number, w: number): number {
  const f = marco(w);
  return f.l + (i * (f.w - f.l - f.r)) / (Math.max(2, n) - 1);
}

/** Trimestre (0..n-1) más cercano a la posición x (unidades del SVG) en un gráfico de ancho `w`. */
export function indiceDe(x: number, n: number, w: number): number {
  const f = marco(w);
  const i = Math.round(((x - f.l) / (f.w - f.l - f.r)) * (Math.max(2, n) - 1));
  return Math.min(n - 1, Math.max(0, i));
}

/** Trimestre al que lleva una tecla desde `actual` entre `n`; sin salirse del rango; undefined si no es una tecla de navegación. */
export function destinoTecla(tecla: string | undefined, actual: number, n: number): number | undefined {
  const desde = Math.max(0, actual);
  const destinos: Record<string, number> = { ArrowRight: Math.min(n - 1, desde + 1), ArrowLeft: Math.max(0, desde - 1), Home: 0, End: n - 1 };
  return Object.hasOwn(destinos, String(tecla)) ? destinos[String(tecla)] : undefined;
}

/** Evento del ratón, del teclado o del foco, en lo que usa el gráfico. */
export interface Evento {
  target: unknown;
  clientX?: number;
  pointerId?: number;
  key?: string;
  preventDefault?(): void;
  stopPropagation?(): void;
}

/** Elemento sobre el que se conecta la interacción (lo cumple cualquier elemento del navegador). */
export interface Elem {
  hidden: boolean;
  innerHTML: string;
  offsetWidth: number;
  clientWidth: number;
  style: { left: string };
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  getAttribute(name: string): string | null;
  querySelector(selector: string): Elem | null;
  closest(selector: string): Elem | null;
  getBoundingClientRect(): { left: number; width: number };
  focus?(): void;
  setPointerCapture?(id: number): void;
  addEventListener(type: string, listener: (e: Evento) => void): void;
}

/** Lo que elige la persona: la unidad y los sectores ocultos. */
export interface EstadoAreas {
  unidad: Unidad;
  ocultos: string[];
  /** Tramo elegido: índices del primer y del último trimestre, ambos incluidos; sin él (o null), la serie completa. */
  tramo?: [number, number] | null;
}

/** Coloca la guía vertical del trimestre activo en la abscisa `x` y la hace visible. */
function moverGuia(wrap: Elem, x: number): void {
  const guia = wrap.querySelector('.oc-guia') as Elem;
  guia.setAttribute('x1', String(x));
  guia.setAttribute('x2', String(x));
  guia.setAttribute('visibility', 'visible');
}

/**
 * Interacción del gráfico sobre su contenedor (que no cambia al redibujar): detalle del trimestre con el ratón, el toque
 * o las flechas (Inicio y Fin también), y resalte del sector bajo el ratón (área o leyenda). Devuelve la función que
 * oculta el detalle (hay que llamarla al redibujar el gráfico).
 */
export function conectar(wrap: Elem, filas: Fila[], nombres: string[], estado: EstadoAreas = { unidad: 'miles', ocultos: Array.of<string>() }): () => void {
  const det = wrap.querySelector('#oc-detalle') as Elem;
  let actual = -1;
  const ocultar = (): void => {
    actual = -1;
    det.hidden = true;
    wrap.querySelector('.oc-guia')?.setAttribute('visibility', 'hidden');
  };
  const mostrar = (i: number): void => {
    const svg = wrap.querySelector('svg') as Elem;
    const vis = recorte(filas, estado.tramo);
    const x = xDe(i, vis.length, Number(svg.getAttribute('width')));
    actual = i;
    det.innerHTML = detalleHtml(vis[i] as Fila, nombres, estado.unidad, estado.ocultos);
    det.hidden = false;
    det.style.left = `${Math.max(0, Math.min(x - det.offsetWidth / 2, wrap.clientWidth - det.offsetWidth))}px`;
    moverGuia(wrap, x);
  };
  const sobre = (e: Evento): void => {
    const svg = (e.target as Elem).closest('svg');
    if (svg === null || e.clientX === undefined) return;
    const r = svg.getBoundingClientRect();
    const w = Number(svg.getAttribute('width'));
    mostrar(indiceDe(((e.clientX - r.left) * w) / r.width, recorte(filas, estado.tramo).length, w));
  };
  const resaltar = (e: Evento): void => {
    const id = (e.target as Elem).closest('[data-sector-id]')?.getAttribute('data-sector-id');
    if (id === undefined || id === null) wrap.removeAttribute('data-resalta');
    else wrap.setAttribute('data-resalta', id);
  };
  wrap.addEventListener('mousemove', sobre);
  wrap.addEventListener('click', sobre);
  wrap.addEventListener('mouseover', resaltar);
  wrap.addEventListener('mouseleave', () => {
    ocultar();
    wrap.removeAttribute('data-resalta');
  });
  wrap.addEventListener('focusin', () => {
    if (actual < 0) mostrar(0);
  });
  wrap.addEventListener('focusout', ocultar);
  wrap.addEventListener('keydown', (e) => {
    const destino = destinoTecla(e.key, actual, recorte(filas, estado.tramo).length);
    if (destino === undefined) return;
    e.preventDefault?.();
    mostrar(destino);
  });
  return ocultar;
}

/** Cambia la unidad o un sector oculto según el elemento pulsado (control o leyenda); false si no era ninguno. */
export function pulsar(e: Evento, estado: EstadoAreas): boolean {
  const t = e.target as Elem;
  const u = t.closest('[data-unidad]')?.getAttribute('data-unidad');
  const s = t.closest('[data-boton]')?.getAttribute('data-boton');
  if (u === 'miles' || u === 'pct') estado.unidad = u;
  else if (typeof s === 'string') estado.ocultos = alternar(estado.ocultos, s);
  else return false;
  return true;
}

/** Refleja el estado en el control y en la leyenda (atributos, sin rehacerlos para no perder el foco). */
export function marcarControles(wrap: Elem, estado: EstadoAreas): void {
  ids().forEach((id) => wrap.querySelector(`[data-boton="${id}"]`)?.setAttribute('aria-pressed', String(!estado.ocultos.includes(id))));
  (['miles', 'pct'] as const).forEach((u) => wrap.querySelector(`[data-unidad="${u}"]`)?.setAttribute('aria-checked', String(u === estado.unidad)));
}

/** Trimestres del tramo, con sus dos extremos; sin tramo, todos. */
export function recorte(filas: Fila[], tramo?: [number, number] | null): Fila[] {
  return tramo === undefined || tramo === null ? filas : filas.slice(tramo[0], tramo[1] + 1);
}

/** Tramo entre dos trimestres dados en cualquier orden (ambos incluidos), dentro de 0..n-1. */
export function tramoEntre(a: number, b: number, n: number): [number, number] {
  return [Math.max(0, Math.min(a, b)), Math.min(n - 1, Math.max(a, b))];
}

/** El tramo que abarca toda la serie no es un tramo: null. */
export function normalizarTramo(t: [number, number], n: number): [number, number] | null {
  return t[0] <= 0 && t[1] >= n - 1 ? null : t;
}

/** Mueve el extremo `cual` del tramo `paso` trimestres; el inicial queda siempre antes del final y ambos dentro de la serie. */
export function moverAsa(t: [number, number], cual: string, paso: number, n: number): [number, number] {
  if (cual === 'ini') return [Math.max(0, Math.min(t[0] + paso, t[1] - 1)), t[1]];
  return [t[0], Math.min(n - 1, Math.max(t[1] + paso, t[0] + 1))];
}

/** Trimestres que mueve una tecla en un control del tramo; undefined si no es una de sus flechas. */
export function pasoTecla(tecla: string | undefined): number | undefined {
  const pasos: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
  return Object.hasOwn(pasos, String(tecla)) ? pasos[String(tecla)] : undefined;
}

/** Estilo de la zona de selección: encima del gráfico de ancho `w`, del primer al último trimestre y de arriba abajo del área. */
export function pistaEstilo(w: number): string {
  const f = marco(w);
  return `left:${f.l}px;top:${f.t}px;width:${f.w - f.l - f.r}px;height:${f.h - f.t - f.b}px`;
}

/** Fija el extremo `cual` del tramo en el trimestre `i`; el inicial queda siempre antes del final y ambos dentro de la serie. */
export function fijarAsa(t: [number, number], cual: string, i: number, n: number): [number, number] {
  if (cual === 'ini') return [Math.max(0, Math.min(i, t[1] - 1)), t[1]];
  return [t[0], Math.min(n - 1, Math.max(i, t[0] + 1))];
}

/** Control de teclado de un extremo del tramo (`ini` o `fin`) en el trimestre `valor`. */
export function asaHtml(cual: 'ini' | 'fin', valor: number, filas: Fila[]): string {
  const nombre = cual === 'ini' ? 'Desde' : 'Hasta';
  const texto = trimestreEje((filas[valor] as Fila).periodo);
  return `<div class="oc-asa" role="slider" tabindex="0" id="oc-asa-${cual}" data-asa="${cual}" data-testid="tramo-${cual === 'ini' ? 'desde' : 'hasta'}" aria-label="${nombre}" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="${filas.length - 1}" aria-valuenow="${valor}" aria-valuetext="${texto}">${nombre} ${texto}</div>`;
}

/** Controles del tramo: sus dos extremos (con el teclado) y, debajo, el sitio de la opción de volver a ver todo. */
export function tramoHtml(filas: Fila[]): string {
  return `<div class="oc-tramo" id="oc-tramo" role="group" aria-label="Tramo de trimestres">${asaHtml('ini', 0, filas)}${asaHtml('fin', filas.length - 1, filas)}<span class="oc-hueco" id="oc-reset-hueco"></span></div>`;
}

/** Botón para volver a ver todos los trimestres (solo existe con un tramo elegido). */
export function resetHtml(): string {
  return '<button type="button" class="oc-opcion" data-reset="1" data-testid="tramo-ver-todos">Ver todos los trimestres</button>';
}

/** Refleja el tramo `t` en los dos extremos: su valor, su texto anunciado y su rótulo. */
export function marcarAsas(doc: Doc, filas: Fila[], t: [number, number]): void {
  (['ini', 'fin'] as const).forEach((cual, k) => {
    const asa = doc.getElementById(`oc-asa-${cual}`);
    if (asa === null) return;
    const texto = trimestreEje(((filas[t[k] as number] ?? filas[0]) as Fila).periodo);
    asa.setAttribute('aria-valuenow', String(t[k]));
    asa.setAttribute('aria-valuetext', texto);
    asa.innerHTML = `${cual === 'ini' ? 'Desde' : 'Hasta'} ${texto}`;
  });
}

/** Refleja el tramo en los controles: los dos extremos y el botón de volver a ver todo, solo con tramo. */
export function actualizarTramo(doc: Doc, filas: Fila[], estado: EstadoAreas): void {
  marcarAsas(doc, filas, estado.tramo ?? [0, filas.length - 1]);
  const hueco = doc.getElementById('oc-reset-hueco');
  const boton = estado.tramo === undefined || estado.tramo === null ? '' : resetHtml();
  if (hueco !== null && hueco.innerHTML !== boton) hueco.innerHTML = boton;
}

/** Trimestre (0..n-1) bajo el puntero en el gráfico de `sup`, con la misma escala que las marcas del eje; -1 sin gráfico. */
export function indiceEnGrafico(sup: Elem, x: number, n: number): number {
  const svg = sup.querySelector('svg');
  if (svg === null) return -1;
  const r = svg.getBoundingClientRect();
  const w = Number(svg.getAttribute('width'));
  return indiceDe(((x - r.left) * w) / (r.width > 0 ? r.width : w), n, w);
}

/**
 * Arrastre sobre el gráfico (ratón o dedo): al soltar llama a `fin` con el trimestre de salida y el de llegada. El puntero
 * solo se captura cuando ya es un arrastre (al pasar a otro trimestre): un clic o un toque sin moverse sigue abriendo el
 * detalle del trimestre, y el clic que llega tras un arrastre no lo abre.
 */
export function arrastrar(sup: Elem, sel: Elem | null, total: () => number, fin: (a: number, b: number) => void): void {
  // `movido` solo se lee tras un pointerdown, que lo pone a false: no hace falta valor inicial.
  const g: { inicio: number; movido?: boolean; hecho: boolean } = { inicio: -1, hecho: false };
  const indice = (e: Evento): number => indiceEnGrafico(sup, e.clientX ?? 0, total());
  const marcar = (a: number, b: number): void => {
    const [lo, hi] = tramoEntre(a, b, total());
    const n = Math.max(1, total() - 1);
    sel?.setAttribute('style', `left:${(lo / n) * 100}%;width:${((hi - lo) / n) * 100}%`);
  };
  const limpiar = (): void => {
    g.inicio = -1;
    sel?.setAttribute('style', 'width:0');
  };
  const mover = (e: Evento): void => {
    const i = indice(e);
    if (!g.movido && i !== g.inicio && e.pointerId !== undefined) sup.setPointerCapture?.(e.pointerId);
    g.movido = g.movido || i !== g.inicio;
    if (g.movido) marcar(g.inicio, i);
  };
  sup.addEventListener('pointerdown', (e) => {
    g.inicio = indice(e);
    g.movido = false;
    g.hecho = false;
  });
  sup.addEventListener('pointermove', (e) => {
    if (g.inicio >= 0) mover(e);
  });
  sup.addEventListener('pointerup', (e) => {
    if (g.inicio < 0) return;
    const a = g.inicio;
    g.hecho = g.movido === true;
    limpiar();
    fin(a, indice(e));
  });
  sup.addEventListener('pointercancel', limpiar);
  sup.addEventListener('click', (e) => {
    if (!g.hecho) return;
    g.hecho = false;
    e.stopPropagation?.();
  });
}

/** Arrastre de un extremo del tramo (ratón o dedo): cada `paso` px es un trimestre; se ve al moverse y se aplica al soltar. */
export function arrastrarAsas(doc: Doc, barra: Elem, filas: Fila[], estado: EstadoAreas, poner: (t: [number, number]) => void): void {
  const n = filas.length;
  const g = { cual: '', x0: 0, v0: 0, t: [0, n - 1] as [number, number] };
  const paso = (): number => Math.max(1, ((doc.getElementById('oc-pista') as unknown as Elem | null)?.getBoundingClientRect().width ?? 0) / Math.max(1, n - 1));
  barra.addEventListener('pointerdown', (e) => {
    const asa = (e.target as Elem).closest('[data-asa]');
    if (asa === null) return;
    g.cual = String(asa.getAttribute('data-asa'));
    g.t = estado.tramo ?? [0, n - 1];
    g.x0 = e.clientX ?? 0;
    g.v0 = g.t[g.cual === 'ini' ? 0 : 1];
    if (e.pointerId !== undefined) asa.setPointerCapture?.(e.pointerId);
  });
  barra.addEventListener('pointermove', (e) => {
    if (g.cual === '') return;
    const base = estado.tramo ?? [0, n - 1];
    g.t = fijarAsa(base, g.cual, g.v0 + Math.round(((e.clientX ?? 0) - g.x0) / paso()), n);
    marcarAsas(doc, filas, g.t);
  });
  const soltar = (aplicar: boolean): void => {
    if (g.cual === '') return;
    const antes = estado.tramo ?? [0, n - 1];
    g.cual = '';
    if (aplicar && (g.t[0] !== antes[0] || g.t[1] !== antes[1])) poner(g.t);
    else marcarAsas(doc, filas, antes);
  };
  barra.addEventListener('pointerup', () => soltar(true));
  barra.addEventListener('pointercancel', () => soltar(false));
}

/** Conecta la selección del tramo: arrastre sobre el gráfico o de sus extremos, flechas en los extremos y el botón de volver a ver todo. */
export function conectarTramo(doc: Doc, filas: Fila[], estado: EstadoAreas, aplicar: () => void): void {
  const sup = doc.getElementById('oc-arrastre') as unknown as Elem | null;
  const sel = doc.getElementById('oc-pista-sel') as unknown as Elem | null;
  const poner = (t: [number, number]): void => {
    estado.tramo = normalizarTramo(t, filas.length);
    aplicar();
  };
  if (sup !== null) {
    arrastrar(sup, sel, () => recorte(filas, estado.tramo).length, (a, b) => {
      const [lo, hi] = tramoEntre(a, b, recorte(filas, estado.tramo).length);
      const base = estado.tramo?.[0] ?? 0;
      if (hi > lo) poner([base + lo, base + hi]);
    });
  }
  const barra = doc.getElementById('oc-tramo') as unknown as Elem | null;
  if (barra === null) return;
  arrastrarAsas(doc, barra, filas, estado, poner);
  barra.addEventListener('keydown', (e) => {
    const cual = (e.target as Elem).closest('[data-asa]')?.getAttribute('data-asa');
    const paso = pasoTecla(e.key);
    if (typeof cual !== 'string' || paso === undefined) return;
    e.preventDefault?.();
    poner(moverAsa(estado.tramo ?? [0, filas.length - 1], cual, paso, filas.length));
  });
  barra.addEventListener('click', (e) => {
    if ((e.target as Elem).closest('[data-reset]') === null) return;
    estado.tramo = null;
    aplicar();
    (doc.getElementById('oc-asa-ini') as unknown as Elem | null)?.focus?.();
  });
}

/** Opciones de `dibujar`: si el gráfico sigue vigente, el estado con que se abre y a quién avisar de cada cambio. */
export interface OpcionesDibujo {
  vigente?: () => boolean;
  inicio?: Partial<EstadoAreas>;
  alCambiar?: (estado: EstadoAreas) => void;
}

/** Estado con que se abre la vista: en miles y con lo que traiga `inicio` (sectores ocultos y tramo). */
export function estadoInicial(inicio?: Partial<EstadoAreas>): EstadoAreas {
  return { unidad: 'miles', ocultos: inicio?.ocultos ?? Array.of<string>(), tramo: inicio?.tramo ?? null };
}

/** Deja el tramo, los controles y la tabla como manda el estado con que se abre la vista. */
export function aplicarInicio(doc: Doc, filas: Fila[], estado: EstadoAreas, wrap: Elem | null, refrescarTabla: () => void): void {
  actualizarTramo(doc, filas, estado);
  if (wrap !== null) marcarControles(wrap, estado);
  refrescarTabla();
}

/** Dibuja el gráfico al ancho de su caja, lo redibuja si cambia la ventana y atiende al control de unidad, a la leyenda y a los filtros. */
export function dibujar(doc: Doc, filas: Fila[], nombres: string[], win: Win, opciones: OpcionesDibujo = {}): void {
  const vigente = opciones.vigente ?? ((): boolean => true);
  const caja: Nodo | null = doc.getElementById('oc-grafico');
  // Sin caja del gráfico (el cuerpo no se ha podido montar) no hay nada que dibujar ni que oír.
  if (caja === null) return;
  const estado = estadoInicial(opciones.inicio);
  // Solo los cambios de la persona (y la aparición) se animan; al cambiar el tamaño de la ventana se redibuja sin animación.
  const pintar = (animar: boolean): void => {
    caja.innerHTML = conAnimacion(graficoAreas(recorte(filas, estado.tramo), caja.clientWidth, nombres, estado.unidad, estado.ocultos), animar);
    doc.getElementById('oc-pista')?.setAttribute('style', pistaEstilo(caja.clientWidth > 0 ? caja.clientWidth : 640));
  };
  pintar(true);
  const wrap = doc.getElementById('oc-wrap') as unknown as Elem | null;
  const ocultar = wrap === null ? undefined : conectar(wrap, filas, nombres, estado);
  const refrescarTabla = (): void => {
    const tabla = doc.getElementById('oc-tabla-datos');
    if (tabla !== null) tabla.innerHTML = tablaAreas(filas, nombres, estado.unidad, estado.ocultos);
  };
  aplicarInicio(doc, filas, estado, wrap, refrescarTabla);
  const trasTramo = (): void => {
    pintar(true);
    ocultar?.();
    actualizarTramo(doc, filas, estado);
    opciones.alCambiar?.(estado);
  };
  const trasControles = (w: Elem): void => {
    pintar(true);
    ocultar?.();
    marcarControles(w, estado);
    refrescarTabla();
    opciones.alCambiar?.(estado);
  };
  conectarTramo(doc, filas, estado, trasTramo);
  if (wrap !== null) wrap.addEventListener('click', (e) => {
    if (pulsar(e, estado)) trasControles(wrap);
  });
  win.addEventListener('resize', () => {
    if (!vigente()) return;
    pintar(false);
    ocultar?.();
  });
}

declare const window: WinAreas;

/**
 * Lee la consulta (ruta relativa a la portada) con un tiempo máximo de `ms` por intento (por defecto 20 s: la app
 * puede tardar hasta 30 s en descargar del INE, y el siguiente intento se une a esa misma descarga) y falla si no es 2xx; guarda su
 * estado en `window.ocupadosEstado` justo antes de devolver el cuerpo (ninguna otra respuesta se cuela entre medias).
 */
export async function cargarOcupados(u: string, ms = 20_000): Promise<unknown> {
  const r = await fetch(u, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`HTTP ${String(r.status)}`);
  return r.json().then((body: unknown) => {
    window.ocupadosEstado = r.headers.get('x-ipc-estado');
    return body;
  });
}

/** Pausa de `ms` con el reloj de la ventana; sin reloj, ninguna. */
export function esperarEn(win: WinAreas, ms: number): Promise<void> {
  return new Promise((resolve) => {
    if (win.setTimeout === undefined) resolve();
    else win.setTimeout(resolve, ms);
  });
}

/**
 * Pide `url` hasta `intentos` veces, con `esperar()` entre dos intentos, hasta tener trimestres: la primera consulta
 * tras arrancar la app puede fallar. Si ningún intento los trae, lanza el último error.
 */
export async function cargarConReintento(load: (url: string) => Promise<unknown>, url: string, intentos: number, esperar: () => Promise<void>): Promise<{ data: unknown; filas: Fila[] }> {
  try {
    const data = await load(url);
    return { data, filas: filasDe(data) };
  } catch (e) {
    if (intentos <= 1) throw e;
  }
  await esperar();
  return cargarConReintento(load, url, intentos - 1, esperar);
}

/** Hueco del cuerpo del bloque: primero el aviso de carga; al llegar la respuesta, los datos o el aviso de error. */
export function cuerpoCargando(): string {
  return `<div class="oc-cuerpo" id="oc-cuerpo" data-testid="vista-principal">${avisoHtml('Cargando los datos de ocupados por sector…', 'relaciones-ocupados-cargando')}</div>`;
}

/** Selector de territorio: un <select> con España (la elegida, salvo que se indique otra) y las comunidades autónomas. */
export function selectorHtml(territorios: Territorio[], elegido: string | undefined = territorios[0]?.slug): string {
  if (territorios.length === 0) return '';
  const opciones = territorios.map((t) => `<option value="${t.slug}"${t.slug === elegido ? ' selected' : ''}>${t.nombre}</option>`).join('');
  return `<div data-testid="filtros-sectores"><label class="oc-territorio" data-testid="filtro-cambio-sectores">Territorio <select class="oc-select" id="oc-territorio" data-testid="filtro-territorio">${opciones}</select></label></div>`;
}

/** Filtros de la dirección (mismos nombres que la vista del IPC): territorio (por su nombre), periodo (año o tramo) y serie (sectores visibles). */
export interface FiltrosUrl {
  slug: string;
  periodo: string;
  serie: string;
}

/**
 * Los filtros de la dirección de la página: el territorio solo si es uno de los del selector (por su nombre, el que se
 * escribe, o por el valor de su opción); sin dirección, los por defecto.
 */
export function leerFiltros(win: WinAreas, territorios: Territorio[]): FiltrosUrl {
  const url = new URLSearchParams(win.location?.search);
  const pedido = url.get('territorio');
  return { slug: territorios.find((t) => t.nombre === pedido || t.slug === pedido)?.slug ?? territorios[0]?.slug ?? '', periodo: url.get('periodo') ?? '', serie: url.get('serie') ?? '' };
}

/** Escribe en la dirección (como la vista del IPC: query, `pushState`) los filtros cambiados; sin historial, no hace nada. */
export function guardarFiltros(win: WinAreas, cambios: Record<string, string>): void {
  if (win.location !== undefined && win.history !== undefined) guardar(win as unknown as Window, cambios);
}

/** Años con al menos dos trimestres (los que forman un tramo), sin repetir y en su orden. */
export function aniosAreas(filas: Fila[]): string[] {
  const anios = filas.map((f) => f.periodo.slice(0, 4));
  return Array.from(new Set(anios)).filter((a) => anios.indexOf(a) !== anios.lastIndexOf(a));
}

/** Tramo de los trimestres de un año (null si es la serie completa o el año no está). */
export function tramoDeAnio(filas: Fila[], anio: string): [number, number] | null {
  const i = filas.findIndex((f) => f.periodo.startsWith(anio));
  const j = filas.map((f) => f.periodo.startsWith(anio)).lastIndexOf(true);
  return i < 0 ? null : normalizarTramo([i, j], filas.length);
}

/** Año cuyos trimestres son justo el tramo; si no es el de ningún año (o no hay tramo), cadena vacía. */
export function anioDeTramo(filas: Fila[], tramo: [number, number] | null | undefined): string {
  const anios = aniosAreas(filas).filter((a) => {
    const t = tramoDeAnio(filas, a);
    return t !== null && t[0] === tramo?.[0] && t[1] === tramo[1];
  });
  return anios[0] ?? '';
}

/** Periodo de la dirección para un tramo: vacío sin tramo, el año si son justo sus trimestres, o «AAAATn-AAAATn». */
export function periodoDeTramo(filas: Fila[], tramo: [number, number] | null | undefined): string {
  if (tramo === null || tramo === undefined) return '';
  const anio = anioDeTramo(filas, tramo);
  return anio !== '' ? anio : `${trimestreEje((filas[tramo[0]] as Fila).periodo)}-${trimestreEje((filas[tramo[1]] as Fila).periodo)}`;
}

/** Tramo de un periodo de la dirección (un año o «AAAATn-AAAATn», por sus trimestres); null si no es válido o es toda la serie. */
export function tramoDePeriodo(filas: Fila[], periodo: string): [number, number] | null {
  if (aniosAreas(filas).includes(periodo)) return tramoDeAnio(filas, periodo);
  const partes = periodo.split('-').map((p) => filas.findIndex((f) => trimestreEje(f.periodo) === p));
  if (partes.length !== 2) return null;
  const [i, j] = partes as [number, number];
  return i < 0 || j <= i ? null : normalizarTramo([i, j], filas.length);
}

/**
 * Periodo válido de la dirección para estos datos: un año de la lista se conserva tal cual (aunque sus trimestres sean
 * toda la serie); un tramo, como lo escribe el gráfico; uno que no existe, vacío («Toda la serie»).
 */
export function periodoValido(filas: Fila[], periodo: string): string {
  return aniosAreas(filas).includes(periodo) ? periodo : periodoDeTramo(filas, tramoDePeriodo(filas, periodo));
}

/** Sectores ocultos según la serie de la dirección: «ninguna» los oculta todos; una lista deja ver solo los suyos; sin sectores válidos, ninguno oculto. */
export function ocultosDeSerie(serie: string): string[] {
  if (serie === 'ninguna') return ids();
  const lista = serie.split(',');
  const vistas = ids().filter((id) => lista.includes(id));
  return vistas.length === 0 ? Array.of<string>() : ids().filter((id) => !vistas.includes(id));
}

/** Serie de la dirección: vacía si se ven todos los sectores, «ninguna» si no se ve ninguno y, si no, los visibles separados por comas. */
export function serieDe(ocultos: string[]): string {
  const vistas = ids().filter((id) => !ocultos.includes(id));
  if (vistas.length === 0) return 'ninguna';
  return vistas.length === ids().length ? '' : vistas.join(',');
}

/** Ruta de la consulta de un territorio: la de España con su trozo cambiado. */
export function urlTerritorio(url: string, slug: string): string {
  return `${url.slice(0, url.lastIndexOf('/') + 1)}${slug}.json`;
}

/** Lo que se sabe de una consulta: la respuesta, sus trimestres (ninguno si falló) y el estado de su descarga. */
export interface Resultado {
  data: unknown;
  filas: Fila[];
  estado: string | null | undefined;
}

/** Lo que acompaña a una pintura: si sigue vigente y los filtros de la dirección. */
export interface ContextoAreas {
  vigente: () => boolean;
  filtros: FiltrosUrl;
}

/** Contexto de una pintura con, tras cada cambio en el gráfico, qué hacer con el periodo nuevo. */
export interface ContextoPintura extends ContextoAreas {
  trasPeriodo: (periodo: string) => void;
}

/** Pone en el cuerpo del bloque los datos con su gráfico , o el aviso de la capa de datos y sin gráfico; tras cada cambio de tramo, `ctx.trasPeriodo` con su periodo. */
export function pintarOcupados(doc: DocAreas, piezas: PiezasAreas, r: Resultado, win: WinAreas, ctx: ContextoPintura): void {
  const filtros = ctx.filtros;
  const cuerpo = doc.getElementById('oc-cuerpo');
  if (cuerpo === null) return;
  const aviso = avisoHtml('No se han podido cargar los datos de ocupados por sector. Vuelve a intentarlo más tarde.', 'relaciones-aviso');
  cuerpo.innerHTML = r.filas.length === 0 ? `<div data-testid="mensaje-error">${aviso}</div>` : cuerpoHtml(r.filas, r.data, piezas.nombres, r.estado);
  if (r.filas.length === 0) return;
  const inicio = { tramo: tramoDePeriodo(r.filas, filtros.periodo), ocultos: ocultosDeSerie(filtros.serie) };
  dibujar(doc, r.filas, piezas.nombres, win, { vigente: ctx.vigente, inicio, alCambiar: (estado) => {
    const periodo = periodoDeTramo(r.filas, estado.tramo);
    const serieElegida = serieDe(estado.ocultos);
    filtros.periodo = periodo;
    filtros.serie = serieElegida;
    guardarFiltros(win, { periodo, serie: serieElegida });
    ctx.trasPeriodo(periodo);
  } });
}

/**
 * Lista del periodo de la página propia de las áreas: «Toda la serie» (vacío), cada año con al menos dos trimestres y, si el
 * elegido es otro tramo («AAAATn-AAAATn»), ese tramo. El valor de cada opción es el periodo que va a la dirección.
 */
export function periodoAreasHtml(filas: Fila[], elegido: string): string {
  const anios = aniosAreas(filas);
  const valores = ['', ...anios, ...(elegido === '' || anios.includes(elegido) ? [] : [elegido])];
  const ops = valores.map((v) => `<option value="${v}"${v === elegido ? ' selected' : ''}>${v === '' ? 'Toda la serie' : v}</option>`).join('');
  return `<label class="oc-territorio">Periodo <select class="oc-select" id="oc-periodo" data-testid="filtro-periodo">${ops}</select></label>`;
}

/** Pone la lista del periodo en su hueco (solo lo tiene la página propia de las áreas) y, al elegir, llama a `alElegir`. */
export function ponerPeriodoAreas(doc: Doc, filas: Fila[], periodo: string, alElegir: (periodo: string) => void): void {
  const hueco = doc.getElementById('areas-periodo');
  if (hueco === null) return;
  hueco.innerHTML = periodoAreasHtml(filas, periodo);
  const lista = doc.getElementById('oc-periodo') as Nodo & { value: string };
  lista.addEventListener('change', () => alElegir(lista.value));
}

/**
 * Pinta los datos (o el aviso) y, con datos, la lista del periodo de la página propia con el periodo válido de la dirección
 * (uno que no existe pasa a «Toda la serie»). Elegir en ella un periodo lo escribe en la dirección y redibuja con su tramo;
 * mover el tramo en el gráfico la vuelve a poner con el periodo nuevo.
 */
export function mostrarOcupados(doc: DocAreas, piezas: PiezasAreas, r: Resultado, win: WinAreas, ctx: ContextoAreas): void {
  const conPeriodo: ContextoPintura = { ...ctx, trasPeriodo: (periodo) => poner(periodo) };
  const poner = (periodo: string): void => ponerPeriodoAreas(doc, r.filas, periodo, (elegido) => {
    ctx.filtros.periodo = elegido;
    guardarFiltros(win, { periodo: elegido });
    pintarOcupados(doc, piezas, r, win, conPeriodo);
  });
  pintarOcupados(doc, piezas, r, win, conPeriodo);
  if (r.filas.length > 0) poner(periodoValido(r.filas, ctx.filtros.periodo));
}

/** Bloquea la lista del periodo mientras llegan los datos de otro territorio: sus años aún son los del anterior. */
export function bloquearPeriodo(doc: Doc): void {
  const lista: (Nodo & { disabled?: boolean }) | null = doc.getElementById('oc-periodo');
  if (lista !== null) lista.disabled = true;
}

/** Con los datos de otro territorio, un periodo que no tienen pasa al válido (el mostrado) también en la dirección. */
export function corregirPeriodo(win: WinAreas, filas: Fila[], filtros: FiltrosUrl): void {
  const periodo = periodoValido(filas, filtros.periodo);
  if (filas.length === 0 || periodo === filtros.periodo) return;
  filtros.periodo = periodo;
  guardarFiltros(win, { periodo });
}

/**
 * Sección «Relaciones» de la portada: añade enseguida la hoja a la cabecera y el bloque de los ocupados (título, selector
 * de territorio y aviso de carga) a la sección «Relaciones» común (`enRelaciones`, que la crea si aún no está); después
 * pide `url` (la consulta «ocupados-sector» de España, relativa a la portada; hasta 3 intentos, a 1,5 s uno de otro) y
 * pone en el cuerpo del bloque los datos con su gráfico, o el aviso de la capa de datos y sin gráfico. Al elegir otro
 * territorio pide la consulta de ese territorio (un intento) y repinta; al volver a España repinta lo de la carga
 * inicial. Una respuesta que llega tarde (ya se eligió otro territorio) se descarta. Sin <main> no hace nada.
 */
export async function montarAreas(doc: DocAreas, piezas: PiezasAreas, url: string, load: (url: string) => Promise<unknown>, win: WinAreas): Promise<void> {
  const main = doc.querySelector('main');
  if (main === null) return;
  doc.head.insertAdjacentHTML('beforeend', piezas.estilo);
  const filtros = leerFiltros(win, piezas.territorios ?? []);
  enRelaciones(doc, piezas.seccion, 'relaciones-ocupados', piezas.marco.replace('<!--cuerpo-->', () => selectorHtml(piezas.territorios ?? [], filtros.slug) + cuerpoCargando()));
  // Testigo de la última elección: una respuesta solo se pinta (y su gráfico se redibuja) si su testigo sigue vigente.
  const inicialTestigo: object = {};
  let testigo: object = inicialTestigo;
  const leer = async (u: string, intentos: number): Promise<Resultado> => {
    // Sin datos tras los reintentos: se muestra el aviso.
    const { data, filas } = await cargarConReintento(load, u, intentos, () => esperarEn(win, 1500)).catch(() => ({ data: undefined, filas: [] as Fila[] }));
    return { data, filas, estado: win.ocupadosEstado };
  };
  const inicialSlug = filtros.slug;
  const inicial = await leer(inicialSlug === (piezas.territorios?.[0]?.slug ?? '') ? url : urlTerritorio(url, inicialSlug), 3);
  mostrarOcupados(doc, piezas, inicial, win, { vigente: () => testigo === inicialTestigo, filtros });
  const selector = doc.getElementById('oc-territorio') as (Partial<Nodo> & { value?: string }) | null;
  // Sin selector que oiga cambios (documento mínimo), solo queda España.
  if (typeof selector?.addEventListener !== 'function') return;
  selector.addEventListener('change', () => {
    const mio: object = {};
    testigo = mio;
    const slug = String(selector.value);
    filtros.slug = slug;
    guardarFiltros(win, { territorio: slug === piezas.territorios?.[0]?.slug ? '' : piezas.territorios?.find((t) => t.slug === slug)?.nombre ?? '' });
    const cuerpo = doc.getElementById('oc-cuerpo');
    if (cuerpo !== null) cuerpo.innerHTML = avisoHtml('Cargando los datos de ocupados por sector…', 'relaciones-ocupados-cargando');
    bloquearPeriodo(doc);
    const datos = slug === inicialSlug && inicial.filas.length > 0 ? Promise.resolve(inicial) : leer(urlTerritorio(url, slug), 1);
    void datos.then((r) => {
      if (testigo !== mio) return;
      corregirPeriodo(win, r.filas, filtros);
      mostrarOcupados(doc, piezas, r, win, { vigente: () => testigo === mio, filtros });
    });
  });
}

/** Funciones del script de la sección, en orden. */
export const AREAS_FUNCTIONS = [ids, repartir, vistaFila, vista, valorTexto, unidadNombre, controlHtml, alternar, pulsar, marcarControles, esFila, filasDe, trimestre, cifra, total, pesoServicios, conclusionAreas, apilar, marco, milesTexto, etiquetasX, n1, ticksY, ticksDe, etiquetaY, avisoUltimo, graficoAreas, conAnimacion, totalCifra, detalleHtml, xDe, indiceDe, destinoTecla, moverGuia, conectar, leyendaHtml, celdaCabecera, celda, filaTabla, tablaAreas, enlaceFuente, fuenteHtml, avisoHtml, cuerpoHtml, dibujar, cargarOcupados, esperarEn, cargarConReintento, enRelaciones, cuerpoCargando, selectorHtml, urlTerritorio, pintarOcupados, periodoAreasHtml, ponerPeriodoAreas, mostrarOcupados, bloquearPeriodo, corregirPeriodo, montarAreas, trimestreEje, recorte, tramoEntre, normalizarTramo, moverAsa, pasoTecla, pistaEstilo, fijarAsa, asaHtml, tramoHtml, resetHtml, marcarAsas, actualizarTramo, indiceEnGrafico, arrastrar, arrastrarAsas, conectarTramo, consulta, valido, guardar, leerFiltros, guardarFiltros, aniosAreas, tramoDeAnio, anioDeTramo, periodoDeTramo, tramoDePeriodo, periodoValido, ocultosDeSerie, serieDe, estadoInicial, aplicarInicio];
