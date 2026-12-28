/**
 * Lógica del Explorador que corre en el navegador: dos selectores de indicador y, si los dos indicadores tienen al menos
 * 3 territorios en común en un mismo periodo, un gráfico de dispersión por territorio con un punto por territorio.
 * Los datos salen solo de la respuesta de «cruce» del fichero propio (el último periodo común de la lista de periodos).
 *
 * Cada función es autocontenida (solo usa otras funciones de esta lista): EXPLORADOR_FUNCTIONS las publica tal cual
 * como el script de la página, así que el código que se prueba aquí es el que ejecuta el navegador.
 */

/** Territorio de una respuesta de «cruce»: sus dos valores y su nombre. */
export interface TerritorioCruce {
  nombre: string;
  valor_a: number;
  valor_b: number;
}

/** Lo que usa la página de una respuesta de «cruce». */
export interface CruceExp {
  periodo: string;
  /** Fuente(s) de los datos: una sola cadena, o la de A y la de B separadas por «; ». */
  fuente?: string;
  indicador_a?: { fuente?: string };
  indicador_b?: { fuente?: string };
  territorios: TerritorioCruce[];
}

/** Rutas (relativas a la página) de los ficheros de «cruce» y los dos indicadores que tienen datos propios. */
export interface RutasExp {
  periodos: string;
  cruce: string;
  base: string;
  otro: string;
  /** Par que solo coincide en el tiempo: indicadores `a` y `b` y carpeta (relativa a la página) de sus ficheros de «cruce». */
  tiempo: { a: string; b: string; dir: string };
}

/** Una fila de la tabla de datos: su etiqueta (territorio o periodo) y el valor de A y de B. */
export interface FilaTablaExp {
  etiqueta: string;
  a: number;
  b: number;
}

/** Un periodo en común de los dos indicadores: el periodo y el valor de cada uno. */
export interface FilaLineasExp {
  periodo: string;
  a: number;
  b: number;
}

/** Elemento del documento que usa el script. */
export interface ElementoExp {
  value: string;
  innerHTML: string;
  addEventListener(tipo: 'change', fn: () => void): void;
}

/** Documento: solo se busca por id. */
export interface DocExp {
  getElementById(id: string): ElementoExp | null;
}

/** Cargador de un fichero JSON (ruta relativa a la página). */
export type CargadorExp = (ruta: string) => Promise<unknown>;

/** Texto sin caracteres que el HTML interprete. */
export function escExp(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Valor con una cifra decimal como mucho, con coma decimal. */
export function cifraExp(v: number): string {
  return String(Math.round(v * 10) / 10).replace('.', ',');
}

/** Posición de `v` entre `min` y `max` mapeada a [desde, hasta]; con un solo valor, el centro. */
export function posExp(v: number, min: number, max: number, desde: number, hasta: number): number {
  return max === min ? (desde + hasta) / 2 : desde + ((v - min) / (max - min)) * (hasta - desde);
}

/** Aviso (sin gráfico) con el texto dado. */
export function avisoExp(texto: string): string {
  return `<p class="exp-aviso" data-testid="explorador-aviso" role="status">${escExp(texto)}</p>`;
}

/** Cómo se cruzan A y B: directo (A es el de la base), invertido (A es el otro) o nulo si no hay datos propios del par. */
export function parejaExp(a: string, b: string, rutas: RutasExp): 'directo' | 'invertido' | null {
  if (a === rutas.base && b === rutas.otro) return 'directo';
  return a === rutas.otro && b === rutas.base ? 'invertido' : null;
}

/** Un punto del gráfico: un círculo con el nombre del territorio y sus dos valores. */
export function puntoExp(t: TerritorioCruce, x: number, y: number, vx: number, vy: number): string {
  const titulo = `${escExp(t.nombre)}: ${cifraExp(vx)}; ${cifraExp(vy)}`;
  return `<circle class="exp-punto" data-testid="chart-point" data-label="${escExp(t.nombre)}" data-a="${vx}" data-b="${vy}" cx="${x}" cy="${y}" r="6"><title>${titulo}</title></circle>`;
}

/** Gráfico de dispersión (SVG): un punto por territorio, con la escala de cada eje entre su mínimo y su máximo. */
export function graficoExp(ts: TerritorioCruce[], invertido: boolean, nombreX: string, nombreY: string): string {
  const xs = ts.map((t) => (invertido ? t.valor_b : t.valor_a));
  const ys = ts.map((t) => (invertido ? t.valor_a : t.valor_b));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const puntos = ts
    .map((t) => {
      const [vx, vy] = invertido ? [t.valor_b, t.valor_a] : [t.valor_a, t.valor_b];
      return puntoExp(t, posExp(vx, x0, x1, 80, 600), posExp(vy, y0, y1, 280, 30), vx, vy);
    })
    .join('');
  const rotulo = (x: number, y: number, ancla: string, texto: string, clase: string): string => `<text class="${clase}" x="${x}" y="${y}" text-anchor="${ancla}">${escExp(texto)}</text>`;
  const ejes =
    '<line class="exp-eje" x1="60" y1="300" x2="620" y2="300"/><line class="exp-eje" x1="60" y1="20" x2="60" y2="300"/>' +
    rotulo(80, 318, 'start', cifraExp(x0), 'exp-marca') +
    rotulo(600, 318, 'end', cifraExp(x1), 'exp-marca') +
    rotulo(54, 280, 'end', cifraExp(y0), 'exp-marca') +
    rotulo(54, 34, 'end', cifraExp(y1), 'exp-marca') +
    rotulo(340, 346, 'middle', nombreX, 'exp-titulo-eje') +
    rotulo(14, 160, 'middle', nombreY, 'exp-titulo-eje').replace('<text ', '<text transform="rotate(-90 14 160)" ');
  return `<svg class="exp-svg" data-testid="explorador-grafico" viewBox="0 0 640 360" role="img" aria-label="Dispersión por territorio: ${escExp(nombreX)} frente a ${escExp(nombreY)}">${ejes}${puntos}</svg>`;
}

/** Coeficiente de correlación de Pearson de los pares (xs[i], ys[i]); NaN si no está definido (varianza nula). */
export function pearsonExp(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = (xs[i] as number) - mx;
    const dy = (ys[i] as number) - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxy / Math.sqrt(sxx * syy);
}

/** «r = X,XX»: 2 decimales, coma decimal y signo menos tipográfico (U+2212) si es negativo. */
export function textoRExp(r: number): string {
  return `r = ${r < 0 ? '\u2212' : ''}${Math.abs(r).toFixed(2).replace('.', ',')}`;
}

/** Fuerza de la relación según |r| (sin redondear): débil < 0,3; moderada de 0,3 a 0,7; fuerte > 0,7. */
export function fuerzaExp(r: number): string {
  const m = Math.abs(r);
  if (m < 0.3) return 'débil';
  return m <= 0.7 ? 'moderada' : 'fuerte';
}

/** Nombre en minúscula inicial (salvo siglas) para usarlo en mitad de frase. */
export function enFraseExp(nombre: string): string {
  return /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(nombre) ? nombre.charAt(0).toLowerCase() + nombre.slice(1) : nombre;
}

/** Frase de conclusión: sentido, fuerza, r y explicación con los nombres de los dos indicadores. */
export function fraseExp(r: number, nombreA: string, nombreB: string): string {
  const pos = r > 0;
  const mas = pos ? 'más' : 'menos';
  return `Relación ${pos ? 'positiva' : 'negativa'} ${fuerzaExp(r)} (${textoRExp(r)}): a más ${enFraseExp(nombreA)} suele corresponder ${mas} ${enFraseExp(nombreB)}. Correlación no es causalidad.`;
}

/**
 * Componente base de los gráficos: la envoltura con su nombre accesible y su tipo, el gráfico, la conclusión en una
 * frase (la misma en todos) y el detalle (leyenda, tabla). Los gráficos del Explorador salen todos de aquí; la animación
 * de entrada (y su desactivación con prefers-reduced-motion) la gestiona la clase `exp-chart` de la hoja.
 */
export function chartBaseExp(tipo: string, etiqueta: string, grafico: string, conclusion: string, detalle: string): string {
  const frase = conclusion === '' ? '' : `<p class="exp-frase" data-testid="chart-conclusion">${escExp(conclusion)}</p>`;
  return `<figure class="exp-chart" data-testid="chart-block" data-chart-base="exp-chart-base" data-chart-type="${tipo}" aria-label="${escExp(etiqueta)}"><div class="exp-grafico" data-testid="chart-plot">${grafico}</div>${frase}${detalle}</figure>`;
}

/** Marcador del bloque del gráfico mientras se cargan los datos. */
export function cargandoExp(): string {
  return '<div class="exp-cargando" data-testid="chart-block" aria-busy="true"><p class="exp-aviso">Cargando datos…</p></div>';
}

/** Parte la cadena única de «fuente» en dos si tiene exactamente un «; »; si no, la usa para A y para B. */
export function partirFuenteExp(f: string): [string, string] {
  const i = f.indexOf('; ');
  const dos = i >= 0 && f.indexOf('; ', i + 2) < 0;
  return dos ? [f.slice(0, i), f.slice(i + 2)] : [f, f];
}

/** Fuente de A y de B (en el orden elegido): la de cada indicador, o la cadena única de «fuente» partida en «; ». */
export function fuentesExp(c: CruceExp, invertido: boolean): [string, string] {
  const [ca, cb] = partirFuenteExp(c.fuente ?? '');
  const fa = c.indicador_a?.fuente ?? ca;
  const fb = c.indicador_b?.fuente ?? cb;
  return invertido ? [fb, fa] : [fa, fb];
}

/** Bloque de fuentes bajo el gráfico: una por indicador elegido, junto a su nombre. */
export function fuentesHtmlExp(nombres: [string, string], fuentes: [string, string]): string {
  const item = (n: string, f: string): string => `<li class="exp-fuente" data-testid="chart-source"><span class="exp-fuente-nombre">${escExp(n)}</span>: <span>${f === '' ? 'fuente no disponible' : escExp(f)}</span></li>`;
  return `<ul class="exp-fuentes" aria-label="Fuentes">${item(nombres[0], fuentes[0])}${item(nombres[1], fuentes[1])}</ul>`;
}

/** Tabla de datos accesible: una fila por punto en común; la primera columna es el territorio o el periodo. */
export function tablaDatosExp(primera: string, filas: FilaTablaExp[], nombreA: string, nombreB: string): string {
  const celda = (v: number): string => `<td data-value="${v}">${cifraExp(v)}</td>`;
  const cuerpo = filas.map((f) => `<tr><th scope="row">${escExp(f.etiqueta)}</th>${celda(f.a)}${celda(f.b)}</tr>`).join('');
  return `<div class="exp-tabla" role="region" aria-label="Datos del gráfico" tabindex="0"><table data-testid="chart-data-table"><caption>Valores por ${primera.toLowerCase()}</caption><thead><tr><th scope="col">${primera}</th><th scope="col">${escExp(nombreA)}</th><th scope="col">${escExp(nombreB)}</th></tr></thead><tbody>${cuerpo}</tbody></table></div>`;
}

/** Texto que dice que se propone el gráfico de dispersión por territorio. */
export function propuestaExp(n: number, periodo: string): string {
  return `<p class="exp-propuesta" data-testid="chart-proposal">Proponemos un gráfico de dispersión por territorio: un punto por cada uno de los ${n} territorios en común, con los datos de ${escExp(periodo)}.</p>`;
}

/** Texto que dice que se propone el gráfico de líneas comparadas en el tiempo. */
export function propuestaLineasExp(n: number, desde: string, hasta: string): string {
  return `<p class="exp-propuesta" data-testid="chart-proposal">Proponemos líneas comparadas en el tiempo: una línea por indicador sobre los ${n} periodos en común, de ${escExp(desde)} a ${escExp(hasta)}.</p>`;
}

/**
 * Vista de una respuesta de «cruce»: la propuesta y el gráfico si hay al menos 3 territorios en común; si no, un aviso.
 * El indicador A va siempre en el eje x y el B en el y, cada uno con su nombre: `invertido` solo dice de qué campo
 * (`valor_a` o `valor_b`) sale cada eje, nunca cambia los nombres.
 */
export function vistaExp(c: CruceExp, invertido: boolean, nombreA: string, nombreB: string): string {
  const r = pearsonExp(c.territorios.map((t) => t.valor_a), c.territorios.map((t) => t.valor_b));
  if (c.territorios.length < 3) return avisoExp('No hay al menos 3 territorios en común para estos dos indicadores, así que no se propone ningún gráfico.');
  const etiqueta = `Dispersión por territorio: ${nombreA} frente a ${nombreB}`;
  const conclusion = Number.isFinite(r) ? fraseExp(r, nombreA, nombreB) : '';
  const filas = c.territorios.map((t) => ({ etiqueta: t.nombre, a: invertido ? t.valor_b : t.valor_a, b: invertido ? t.valor_a : t.valor_b }));
  const detalle = fuentesHtmlExp([nombreA, nombreB], fuentesExp(c, invertido)) + tablaDatosExp('Territorio', filas, nombreA, nombreB);
  return propuestaExp(c.territorios.length, c.periodo) + chartBaseExp('dispersion', etiqueta, graficoExp(c.territorios, invertido, nombreA, nombreB), conclusion, detalle);
}

/** Atributos del punto en común de un periodo (solo en la serie A, para que haya uno por periodo). */
export function marcaPuntoExp(indice: number, fila: FilaLineasExp | undefined): string {
  return indice === 0 && fila !== undefined ? ` data-testid="chart-point" data-label="${escExp(fila.periodo)}" data-a="${fila.a}" data-b="${fila.b}"` : '';
}

/** Recta de una serie del gráfico de líneas (un trazo con su recorrido y un marcador por periodo), con su escala propia. */
export function lineaExp(valores: number[], indice: number, filas: FilaLineasExp[] = []): string {
  const [min, max] = [Math.min(...valores), Math.max(...valores)];
  const xy = valores.map((v, i): [number, number] => [posExp(i, 0, valores.length - 1, 80, 560), posExp(v, min, max, 280, 30)]);
  const trazo = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const marcas = xy.map(([x, y], i) => `<circle class="exp-marca-linea exp-serie-${indice}"${marcaPuntoExp(indice, filas[i])} cx="${x}" cy="${y}" r="${indice === 0 ? 4 : 6}"/>`).join('');
  return `<path class="exp-linea exp-serie-${indice}" data-testid="chart-series-line" pathLength="1" fill="none" d="${trazo}"/>${marcas}`;
}

/** Gráfico de líneas (SVG): una línea por indicador sobre un único eje de periodos, cada una a su escala. */
export function graficoLineasExp(filas: FilaLineasExp[], nombreA: string, nombreB: string): string {
  const n = filas.length;
  const marcas = filas.map((f, i) => `<text class="exp-marca" x="${posExp(i, 0, n - 1, 80, 560)}" y="318" text-anchor="middle">${escExp(f.periodo)}</text>`).join('');
  const eje = `<g class="exp-eje-x" data-testid="chart-axis-x"><line class="exp-eje" x1="60" y1="300" x2="620" y2="300"/>${marcas}</g>`;
  const lineas = lineaExp(filas.map((f) => f.a), 0, filas) + lineaExp(filas.map((f) => f.b), 1);
  return `<svg class="exp-svg" data-testid="explorador-grafico" viewBox="0 0 640 360" role="img" aria-label="Líneas comparadas en el tiempo: ${escExp(nombreA)} y ${escExp(nombreB)}, cada una a su escala">${eje}${lineas}</svg>`;
}

/** Leyenda del gráfico de líneas: el nombre de cada indicador con el trazo de su línea. */
export function leyendaLineasExp(nombreA: string, nombreB: string): string {
  const item = (nombre: string, i: number): string => `<li class="exp-leyenda-item exp-leyenda-${i}" data-testid="chart-legend-item">${escExp(nombre)}</li>`;
  return `<ul class="exp-leyenda" aria-label="Leyenda">${item(nombreA, 0)}${item(nombreB, 1)}</ul>`;
}

/** Tabla de datos del gráfico de líneas: una fila por periodo con el valor de cada indicador. */
export function tablaLineasExp(filas: FilaLineasExp[], nombreA: string, nombreB: string): string {
  return tablaDatosExp('Periodo', filas.map((f) => ({ etiqueta: f.periodo, a: f.a, b: f.b })), nombreA, nombreB);
}

/** Vista de las líneas comparadas en el tiempo; con menos de 3 periodos en común o sin variación, un aviso. */
export function vistaLineasExp(filas: FilaLineasExp[], nombreA: string, nombreB: string, fuentes: [string, string] = ['', '']): string {
  const r = pearsonExp(filas.map((f) => f.a), filas.map((f) => f.b));
  if (filas.length < 3 || !Number.isFinite(r)) return avisoExp('No hay al menos 3 periodos en común con datos que varíen, así que no se propone ningún gráfico.');
  const etiqueta = `Líneas comparadas en el tiempo: ${nombreA} y ${nombreB}`;
  const detalle = leyendaLineasExp(nombreA, nombreB) + fuentesHtmlExp([nombreA, nombreB], fuentes) + tablaLineasExp(filas, nombreA, nombreB);
  const [primero, ultimo] = [filas[0] as FilaLineasExp, filas[filas.length - 1] as FilaLineasExp];
  return propuestaLineasExp(filas.length, primero.periodo, ultimo.periodo) + chartBaseExp('lineas', etiqueta, graficoLineasExp(filas, nombreA, nombreB), fraseExp(r, nombreA, nombreB), detalle);
}

/** Cómo se cruzan A y B en el tiempo: directo (A es el primero del par), invertido o nulo si no son el par de líneas. */
export function parejaLineasExp(a: string, b: string, rutas: RutasExp): 'directo' | 'invertido' | null {
  if (a === rutas.tiempo.a && b === rutas.tiempo.b) return 'directo';
  return a === rutas.tiempo.b && b === rutas.tiempo.a ? 'invertido' : null;
}

/** Fila de un periodo a partir de su respuesta de «cruce» (el territorio España, o el primero): valores en el orden del par elegido. */
export function filaLineasExp(c: CruceExp, invertido: boolean): FilaLineasExp {
  const t = c.territorios.find((x) => x.nombre === 'España') ?? c.territorios[0];
  if (t === undefined) throw new Error('cruce sin territorios');
  return { periodo: c.periodo, a: invertido ? t.valor_b : t.valor_a, b: invertido ? t.valor_a : t.valor_b };
}

/** Último periodo de la lista de periodos comunes (`{ periodos: [...] }`); undefined si no hay ninguno. */
export function ultimoExp(lista: unknown): string | undefined {
  const periodos = (lista as { periodos?: unknown } | null)?.periodos;
  return Array.isArray(periodos) ? (periodos[periodos.length - 1] as string | undefined) : undefined;
}

/** Lo que pide una pintura: el sentido del par, los nombres de los ejes y si sigue siendo la petición vigente. */
export interface PeticionExp {
  modo: 'directo' | 'invertido';
  nombreA: string;
  nombreB: string;
  vigente: () => boolean;
}

/** Descarga la respuesta de «cruce» del periodo más reciente en común y la pinta en `salida`; los fallos se avisan. */
export function pintarExp(salida: ElementoExp, cargar: CargadorExp, rutas: RutasExp, p: PeticionExp): Promise<void> {
  return cargar(rutas.periodos)
    .then((lista) => {
      const periodo = ultimoExp(lista);
      if (periodo === undefined) throw new Error();
      return cargar(`${rutas.cruce}${periodo}.json`);
    })
    .then((c) => {
      if (p.vigente()) salida.innerHTML = vistaExp(c as CruceExp, p.modo === 'invertido', p.nombreA, p.nombreB);
    })
    .catch(() => {
      if (p.vigente()) salida.innerHTML = avisoExp('No se han podido cargar los datos del cruce.');
    });
}

/** Descarga la respuesta de «cruce» de cada periodo en común del par de líneas y las pinta en `salida`; los fallos se avisan. */
export function pintarLineasExp(salida: ElementoExp, cargar: CargadorExp, rutas: RutasExp, p: PeticionExp): Promise<void> {
  const dir = rutas.tiempo.dir;
  return cargar(`${dir}periodos.json`)
    .then((lista) => Promise.all(((lista as { periodos: string[] }).periodos).map((periodo) => cargar(`${dir}${periodo}.json`))))
    .then((cs) => {
      const filas = cs.map((c) => filaLineasExp(c as CruceExp, p.modo === 'invertido'));
      if (p.vigente()) salida.innerHTML = vistaLineasExp(filas, p.nombreA, p.nombreB, fuentesExp(cs[0] as CruceExp, p.modo === 'invertido'));
    })
    .catch(() => {
      if (p.vigente()) salida.innerHTML = avisoExp('No se han podido cargar los datos del cruce.');
    });
}

/** Monta el Explorador: al cambiar cualquiera de los dos selectores, propone y dibuja el cruce (o avisa). */
export function montarExp(doc: DocExp, cargar: CargadorExp, rutas: RutasExp, nombres: Record<string, string>): void {
  const a = doc.getElementById('exp-a');
  const b = doc.getElementById('exp-b');
  const salida = doc.getElementById('exp-salida');
  if (a === null || b === null || salida === null) return;
  let vigente: object = {};
  const actualizar = (): void => {
    const mio = {};
    vigente = mio;
    const lineas = parejaLineasExp(a.value, b.value, rutas);
    const modo = lineas ?? parejaExp(a.value, b.value, rutas);
    const peticion = { modo: modo ?? 'directo', nombreA: nombres[a.value] ?? a.value, nombreB: nombres[b.value] ?? b.value, vigente: () => mio === vigente };
    if (a.value === b.value) salida.innerHTML = avisoExp('Elige dos indicadores distintos para compararlos.');
    else if (modo === null) salida.innerHTML = avisoExp('No hay al menos 3 territorios en común para estos dos indicadores, así que no se propone ningún gráfico.');
    else {
      salida.innerHTML = cargandoExp();
      void (lineas === null ? pintarExp : pintarLineasExp)(salida, cargar, rutas, peticion);
    }
  };
  a.addEventListener('change', actualizar);
  b.addEventListener('change', actualizar);
  actualizar();
}

/** Funciones del script, en orden. */
export const EXPLORADOR_FUNCTIONS = [escExp, cifraExp, posExp, avisoExp, parejaExp, puntoExp, graficoExp, pearsonExp, textoRExp, fuerzaExp, enFraseExp, fraseExp, chartBaseExp, cargandoExp, partirFuenteExp, fuentesExp, fuentesHtmlExp, tablaDatosExp, marcaPuntoExp, propuestaExp, propuestaLineasExp, vistaExp, lineaExp, graficoLineasExp, leyendaLineasExp, tablaLineasExp, vistaLineasExp, parejaLineasExp, filaLineasExp, ultimoExp, pintarExp, pintarLineasExp, montarExp];
