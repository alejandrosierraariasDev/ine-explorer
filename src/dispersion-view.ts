/**
 * Gráfico de dispersión de «Relaciones» (renta neta media por persona frente a tasa de paro, un punto por territorio).
 * Sus datos salen solo de la consulta «cruce». Igual que relaciones-view.ts, cada función se publica con su texto en
 * el script de la página (CLIENT_FUNCTIONS), así que solo usan otras funciones de esa lista.
 */

/** Un territorio de la respuesta de «cruce». */
export interface Territorio {
  codigo: string;
  nombre: string;
  valor_a: number;
  valor_b: number;
}

/** Lo que el gráfico usa de la respuesta de «cruce». */
export interface CruceDatos {
  periodo: string;
  territorios: Territorio[];
}

/** Petición de «cruce» (ruta relativa a la página) de renta y paro en un año. */
export function cruceUrl(anio: number): string {
  return `cruce?indicador_a=renta-neta-media-persona&indicador_b=tasa-paro&periodo=${anio}`;
}

/** ¿Es un territorio con nombre y los dos valores numéricos? */
export function isTerritorio(t: unknown): t is Territorio {
  if (typeof t !== 'object' || t === null) return false;
  const { codigo, nombre, valor_a, valor_b } = t as Record<string, unknown>;
  return typeof codigo === 'string' && typeof nombre === 'string' && Number.isFinite(valor_a) && Number.isFinite(valor_b);
}

/** Respuesta de «cruce» → periodo y territorios (cada uno una sola vez); lanza si no trae ninguno. */
export function cruceDatos(data: unknown): CruceDatos {
  const { periodo, territorios } = (data ?? {}) as { periodo?: unknown; territorios?: unknown };
  if (typeof periodo !== 'string' || !Array.isArray(territorios)) throw new Error('La respuesta de cruce no es válida');
  const vistos = new Set<string>();
  const lista = territorios.filter(isTerritorio).filter((t) => !vistos.has(t.codigo) && vistos.add(t.codigo));
  if (lista.length === 0) throw new Error('La respuesta de cruce no trae territorios');
  return { periodo, territorios: lista };
}

/**
 * Pide «cruce» del último año que tiene renta y paro a la vez: empieza por `desde` y retrocede hasta `intentos` años
 * mientras la respuesta sea «no hay datos» (404). Cualquier otro fallo se propaga.
 */
export async function cargarCruce(load: (url: string) => Promise<unknown>, desde: number, intentos = 8): Promise<CruceDatos> {
  for (let i = 0; i < intentos; i++) {
    try {
      return cruceDatos(await load(cruceUrl(desde - i)));
    } catch (e) {
      if (!(e instanceof Error) || e.message !== 'HTTP 404') throw e;
    }
  }
  throw new Error('No hay un año con renta y paro');
}

/** Paso «redondo» (1, 2, 5 o 10 por una potencia de 10) para unas 4 divisiones de `span`. */
export function pasoLineal(span: number): number {
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * pow;
}

/** Coordenada con un decimal como mucho y sin «.0» sobrante. */
export function c1(v: number): string {
  return String(Number(v.toFixed(1)));
}

/** Cifra con una decimal y coma: «12,5». */
export function dec1(v: number): string {
  return (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
}

/** Marcas «redondas» que cubren [lo, hi]. */
export function marcasLineales(lo: number, hi: number): number[] {
  const step = pasoLineal(hi - lo || 1);
  const first = Math.floor(lo / step);
  const count = Math.max(1, Math.ceil(hi / step) - first);
  return Array.from({ length: count + 1 }, (_, i) => Number(((first + i) * step).toFixed(6)));
}

/** «12345» → «12 345 €» (separador de miles fino, como en el resto de cifras de la web, sin decimales). */
export function euros(v: number): string {
  return `${String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')} €`;
}

/** Nombre accesible de un punto: el territorio. */
export function nombrePunto(t: Territorio): string {
  return t.nombre;
}

/** SVG de dispersión: X = renta (€), Y = paro (%), un círculo marcado por territorio y los rótulos de los ejes. */
export function dispersion(d: CruceDatos, width: number): string {
  const w = width > 0 ? width : 640;
  const h = Math.round(Math.min(440, Math.max(280, w * 0.6)));
  const [l, r, t, b] = [64, 16, 16, 56];
  const xs = marcasLineales(Math.min(...d.territorios.map((q) => q.valor_a)), Math.max(...d.territorios.map((q) => q.valor_a)));
  const ys = marcasLineales(0, Math.max(...d.territorios.map((q) => q.valor_b)));
  const [x0, x1, y1] = [xs[0] as number, xs[xs.length - 1] as number, ys[ys.length - 1] as number];
  const x = (v: number): number => l + ((v - x0) / (x1 - x0)) * (w - l - r);
  const y = (v: number): number => t + ((y1 - v) / y1) * (h - t - b);
  const gridY = ys.map((v) => `<line class="rel-grid" x1="${l}" x2="${w - r}" y1="${c1(y(v))}" y2="${c1(y(v))}"/><text class="rel-axis rel-axis-y" x="${l - 8}" y="${c1(y(v))}">${dec1(v).replace(',0', '')} %</text>`).join('');
  const ticksX = xs.map((v) => `<text class="rel-axis rel-axis-x" x="${c1(x(v))}" y="${h - b + 18}">${euros(v)}</text>`).join('');
  const dots = d.territorios
    .map((q) => `<circle data-testid="relaciones-punto" class="punto punto-disp" cx="${c1(x(q.valor_a))}" cy="${c1(y(q.valor_b))}" r="6" data-renta="${q.valor_a}" data-paro="${q.valor_b}" role="graphics-symbol" aria-label="${nombrePunto(q)}"><title>${nombrePunto(q)}: ${euros(q.valor_a)}, ${dec1(q.valor_b)} %</title></circle>`)
    .join('');
  const ejeX = `<text class="rel-axis-title" data-testid="relaciones-eje-x" x="${c1((l + w - r) / 2)}" y="${h - 8}" text-anchor="middle">Renta neta media por persona (€)</text>`;
  const ejeY = `<text class="rel-axis-title" data-testid="relaciones-eje-y" x="${c1(-(t + (h - t - b) / 2))}" y="14" text-anchor="middle" transform="rotate(-90)">Tasa de paro (%)</text>`;
  return `<svg class="rel-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="graphics-document" aria-roledescription="gráfico de dispersión" aria-label="Renta neta media por persona y tasa de paro por comunidad autónoma, ${d.periodo}">${gridY}${ticksX}${ejeX}${ejeY}${dots}</svg>`;
}

/** Lo que la página usa de un elemento. */
export interface NodoDisp {
  innerHTML: string;
  textContent: string | null;
  clientWidth: number;
}

/** Lo que la página usa del documento y de la ventana para este gráfico. */
export interface DocDisp {
  getElementById(id: string): NodoDisp | null;
}

/** Dibuja el gráfico de dispersión con la respuesta de «cruce» (si la página lo trae); si falla, lo dice en el aviso. */
export async function montarDispersion(doc: DocDisp, load: (url: string) => Promise<unknown>, win: { addEventListener(t: string, f: () => void): void }, anio = new Date().getFullYear()): Promise<void> {
  const [caja, aviso] = [doc.getElementById('rel-dispersion'), doc.getElementById('rel-dispersion-aviso')];
  if (caja === null) return;
  try {
    const d = await cargarCruce(load, anio);
    const draw = (): void => {
      caja.innerHTML = dispersion(d, caja.clientWidth);
    };
    draw();
    win.addEventListener('resize', draw);
    if (aviso !== null) aviso.textContent = `${d.territorios.length} territorios, año ${d.periodo}`;
  } catch {
    caja.innerHTML = '';
    if (aviso !== null) aviso.textContent = 'No se han podido cargar los datos de renta y paro. Vuelve a intentarlo más tarde.';
  }
}

/** Funciones que forman el script de la dispersión, en orden. */
export const DISPERSION_FUNCTIONS = [cruceUrl, isTerritorio, cruceDatos, cargarCruce, pasoLineal, c1, dec1, marcasLineales, euros, nombrePunto, dispersion, montarDispersion];

/** Ruta del script de la dispersión. */
export const DISPERSION_SCRIPT_PATH = '/relaciones-dispersion.js';

/** Lector de «cruce»: un 404 («sin datos de ese año») es un error con el texto «HTTP 404». */
export const LOADER_CRUCE = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()})}";

/** Script de la dispersión (/relaciones-dispersion.js): las funciones, cada una en su línea, y la llamada que lo arranca. */
export const DISPERSION_SCRIPT = `(function(){\n${DISPERSION_FUNCTIONS.map(String).join('\n')}\nmontarDispersion(document,${LOADER_CRUCE},window);})();\n`;
