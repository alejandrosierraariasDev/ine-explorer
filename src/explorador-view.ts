/**
 * Lógica del Explorador que corre en el navegador: dos selectores de indicador y, con los ficheros de «cruce» del par
 * elegido (siempre se piden), un gráfico de dispersión si hay al menos 3 territorios en común en el último periodo,
 * líneas en el tiempo si hay al menos 3 periodos en común, o el aviso de datos insuficientes.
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

/** Aviso de datos insuficientes (el de «pocos datos»), con su marca de prueba. */
export function pocosDatosExp(): string {
  return `<div data-testid="explorador-aviso-pocos-datos">${avisoExp('No hay suficientes datos en común para comparar estos indicadores')}</div>`;
}

/** Estado de carga mientras llegan los datos del par (sin gráfico ni aviso de datos insuficientes). */
export function cargandoExp(): string {
  return '<div class="exp-cargando" data-testid="chart-block" aria-busy="true"><p class="exp-aviso" data-testid="explorador-cargando" role="status">Cargando los datos del cruce…</p></div>';
}

/** Un punto del gráfico: un círculo con el nombre del territorio y sus dos valores. */
export function puntoExp(t: TerritorioCruce, x: number, y: number, vx: number, vy: number): string {
  const titulo = `${escExp(t.nombre)}: ${cifraExp(vx)}; ${cifraExp(vy)}`;
  return `<g class="exp-punto-grupo" data-testid="grafico-punto"><circle class="exp-punto" data-testid="chart-point" data-label="${escExp(t.nombre)}" data-a="${vx}" data-b="${vy}" cx="${x}" cy="${y}" r="6"><title>${titulo}</title></circle></g>`;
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
  return `<svg class="exp-svg" data-testid="grafico-propuesto" viewBox="0 0 640 360" role="img" aria-label="Dispersión por territorio: ${escExp(nombreX)} frente a ${escExp(nombreY)}">${ejes}${puntos}</svg>`;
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
  const texto = escExp(conclusion).replace(/r = \u2212?\d,\d\d/, '<span data-testid="valor-r">$&</span>');
  const frase = conclusion === '' ? '' : `<div data-testid="explorador-r-frase"><p class="exp-frase" data-testid="chart-conclusion"><span data-testid="frase-relacion">${texto}</span></p></div>`;
  return `<figure class="exp-chart" data-testid="chart-block" data-chart-base="exp-chart-base" data-chart-type="${tipo}" aria-label="${escExp(etiqueta)}"><figcaption class="exp-titulo-grafico" data-testid="chart-title">${escExp(etiqueta)}</figcaption><div class="exp-grafico" data-testid="chart-plot"><div class="exp-caja" data-testid="explorador-grafico-${tipo === 'lineas' ? 'lineas' : 'dispersion'}">${grafico}</div></div>${frase}${detalle}</figure>`;
}

/** Parte la cadena única de «fuente» en dos si tiene exactamente un «; »; si no, la usa para A y para B. */
export function partirFuenteExp(f: string): [string, string] {
  const i = f.indexOf('; ');
  const dos = i >= 0 && !f.includes('; ', i + 2);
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
  return `<ul class="exp-fuentes" data-testid="explorador-fuente" aria-label="Fuentes">${item(nombres[0], fuentes[0])}${item(nombres[1], fuentes[1])}</ul>`;
}

/** Tabla de datos accesible: una fila por punto en común; la primera columna es el territorio o el periodo. */
export function tablaDatosExp(primera: string, filas: FilaTablaExp[], nombreA: string, nombreB: string): string {
  const celda = (v: number): string => `<td data-value="${v}">${cifraExp(v)}</td>`;
  const cuerpo = filas.map((f) => `<tr><th scope="row">${escExp(f.etiqueta)}</th>${celda(f.a)}${celda(f.b)}</tr>`).join('');
  return `<div class="exp-tabla" data-testid="chart-data-table" role="region" aria-label="Datos del gráfico" tabindex="0"><table data-testid="explorador-tabla"><caption>Valores por ${primera.toLowerCase()}</caption><thead><tr><th scope="col">${primera}</th><th scope="col">${escExp(nombreA)}</th><th scope="col">${escExp(nombreB)}</th></tr></thead><tbody>${cuerpo}</tbody></table></div>`;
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
  if (c.territorios.length < 3) return pocosDatosExp();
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
  return `<svg class="exp-svg" data-testid="grafico-propuesto" viewBox="0 0 640 360" role="img" aria-label="Líneas comparadas en el tiempo: ${escExp(nombreA)} y ${escExp(nombreB)}, cada una a su escala">${eje}${lineas}</svg>`;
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
  if (filas.length < 3 || !Number.isFinite(r)) return pocosDatosExp();
  const etiqueta = `Líneas comparadas en el tiempo: ${nombreA} y ${nombreB}`;
  const detalle = leyendaLineasExp(nombreA, nombreB) + fuentesHtmlExp([nombreA, nombreB], fuentes) + tablaLineasExp(filas, nombreA, nombreB);
  const [primero, ultimo] = [filas[0] as FilaLineasExp, filas[filas.length - 1] as FilaLineasExp];
  return propuestaLineasExp(filas.length, primero.periodo, ultimo.periodo) + chartBaseExp('lineas', etiqueta, graficoLineasExp(filas, nombreA, nombreB), fraseExp(r, nombreA, nombreB), detalle);
}

/** Fila de un periodo a partir de su respuesta de «cruce» (el territorio España, o el primero): valores en el orden del par elegido. */
export function filaLineasExp(c: CruceExp, invertido: boolean): FilaLineasExp {
  const t = c.territorios.find((x) => x.nombre === 'España') ?? c.territorios[0];
  if (t === undefined) throw new Error('cruce sin territorios');
  return { periodo: c.periodo, a: invertido ? t.valor_b : t.valor_a, b: invertido ? t.valor_a : t.valor_b };
}

/** Periodos de la lista de periodos comunes (`{ periodos: [...] }`); vacía si no hay lista (un 404 es `null`). */
export function periodosExp(lista: unknown): string[] {
  const periodos = (lista as { periodos?: unknown } | null)?.periodos;
  return Array.isArray(periodos) ? (periodos as string[]) : [];
}

/**
 * Respuestas de «cruce» por periodo que trae la lista de periodos (`cruces`); `undefined` si no las trae (entonces cada
 * periodo se pide en su fichero).
 */
export function crucesExp(lista: unknown): Record<string, CruceExp> | undefined {
  const cruces = (lista as { cruces?: unknown } | null)?.cruces;
  return typeof cruces === 'object' && cruces !== null ? (cruces as Record<string, CruceExp>) : undefined;
}

/**
 * Lector de un periodo del par: de los `cruces` de la lista si los trae (sin pedir nada; `null` si falta ese periodo);
 * si no, de su fichero.
 */
export function lectorExp(cargar: CargadorExp, par: ParExp, cruces: Record<string, CruceExp> | undefined): CargadorExp {
  if (cruces === undefined) return (periodo) => cargar(rutaParExp(par, periodo));
  return (periodo) => Promise.resolve(Object.hasOwn(cruces, periodo) ? cruces[periodo] : null);
}

/** Par tal como se piden sus ficheros: en el orden de `orden` (el de los datos guardados); `invertido` si A va detrás. */
export interface ParExp {
  x: string;
  y: string;
  invertido: boolean;
}

/** Orden de los ficheros de un par: el de `orden`; `invertido` dice que `valor_a` es de B (los nombres no cambian nunca). */
export function parExp(a: string, b: string, orden: readonly string[]): ParExp {
  return orden.indexOf(a) > orden.indexOf(b) ? { x: b, y: a, invertido: true } : { x: a, y: b, invertido: false };
}

/** Ruta (relativa a la página) de un fichero de «cruce» del par: «periodos» o un periodo. */
export function rutaParExp(par: ParExp, fichero: string): string {
  return `data/cruce/${par.x}/${par.y}/${fichero}.json`;
}

/** Lo que pide una pintura: los dos indicadores, sus nombres, el orden de los datos y si sigue siendo la petición vigente. */
export interface PeticionExp {
  a: string;
  b: string;
  nombreA: string;
  nombreB: string;
  orden: readonly string[];
  vigente: () => boolean;
  /** Periodo pedido (si el par no lo tiene, se usa el último en común). */
  periodo?: string;
  /** Territorio elegido: se marca en la vista. */
  territorio?: string;
  /** Recibe los periodos en común del par en cuanto se conocen. */
  alPeriodos?: (periodos: string[]) => void;
  /** Datos al día del periodo que se va a dibujar (su propio fichero, pedido a la red); sin él, los de la lista. */
  fresco?: (c: CruceExp) => Promise<CruceExp>;
}

/**
 * Con el «cruce» del último periodo (`c`, `null` si no hay datos): 3 o más territorios, la dispersión; si no, con 3 o
 * más periodos, las líneas en el tiempo (lee los demás periodos con `leer`); si no, el aviso de datos insuficientes.
 */
export function decidirExp(leer: CargadorExp, par: ParExp, periodos: string[], c: CruceExp | null, p: PeticionExp): Promise<string> {
  if (c !== null && c.territorios.length >= 3) return (p.fresco === undefined ? Promise.resolve(c) : p.fresco(c)).then((x) => vistaExp(x, par.invertido, p.nombreA, p.nombreB));
  if (periodos.length < 3) return Promise.resolve(pocosDatosExp());
  return Promise.all(periodos.slice(0, -1).map((x) => leer(x))).then((cs) => {
    const datos = [...cs, c].filter((x) => x !== null) as CruceExp[];
    const filas = datos.map((x) => filaLineasExp(x, par.invertido));
    const primero = datos[0];
    return vistaLineasExp(filas, p.nombreA, p.nombreB, primero === undefined ? undefined : fuentesExp(primero, par.invertido));
  });
}

/** ¿Es una respuesta de «cruce» que da para la dispersión (una lista de 3 o más territorios)? */
export function dispersableExp(x: unknown): x is CruceExp {
  const t = (x as { territorios?: unknown } | null)?.territorios;
  return Array.isArray(t) && t.length >= 3;
}

/**
 * Datos al día del periodo de `c` (FACT-95): su propio fichero, pedido a la red (sin red, el service worker da la copia
 * de la última visita); si no se puede leer o no da para la dispersión, `c` (la copia que trae la lista de periodos).
 */
export function frescoExp(cargar: CargadorExp, par: ParExp, c: CruceExp): Promise<CruceExp> {
  return cargar(rutaParExp(par, c.periodo)).then(
    (f) => (dispersableExp(f) ? f : c),
    () => c,
  );
}

/**
 * Vista de un par: una sola petición de «cruce» (la lista de periodos en común, con la respuesta de cada uno) decide
 * entre aviso y gráfico; solo si la lista no trae las respuestas se piden los ficheros de los periodos. Si sale la
 * dispersión, su periodo se pide además a su fichero (`frescoExp`): con red, el Explorador dibuja los datos al día.
 */
export function cruceParExp(cargar: CargadorExp, p: PeticionExp): Promise<string> {
  const par = parExp(p.a, p.b, p.orden);
  return cargar(rutaParExp(par, 'periodos')).then((lista) => {
    const periodos = periodosExp(lista);
    p.alPeriodos?.(periodos);
    const ultimo = periodos[periodos.length - 1];
    if (ultimo === undefined) return Promise.resolve(pocosDatosExp());
    const cruces = crucesExp(lista);
    const q = cruces === undefined ? p : { ...p, fresco: (c: CruceExp) => frescoExp(cargar, par, c) };
    return elegidoExp(lectorExp(cargar, par, cruces), par, periodos, q);
  });
}

/**
 * Vista del periodo pedido si el par lo tiene y da para la dispersión (3 o más territorios); si no, la de siempre, con el
 * último periodo en común (`periodos` no está vacía).
 */
export function elegidoExp(leer: CargadorExp, par: ParExp, periodos: string[], p: PeticionExp): Promise<string> {
  const ultimo = periodos[periodos.length - 1] as string;
  const pedido = periodos.find((x) => x === p.periodo) ?? ultimo;
  return leer(pedido).then((c) => {
    const cruce = c as CruceExp | null;
    if (pedido === ultimo || (cruce !== null && cruce.territorios.length >= 3)) return decidirExp(leer, par, periodos, cruce, p);
    return leer(ultimo).then((u) => decidirExp(leer, par, periodos, u as CruceExp | null, p));
  });
}

/** Marca en la vista (puntos y filas de la tabla) el territorio elegido; sin territorio, la deja igual. */
export function marcarTerritorioExp(html: string, territorio: string): string {
  if (territorio === '') return html;
  const t = escExp(territorio);
  return html
    .split(`data-label="${t}"`)
    .join(`data-label="${t}" data-elegido="true"`)
    .split(`<th scope="row">${t}</th>`)
    .join(`<th scope="row" data-elegido="true">${t}</th>`);
}

/** Opciones de la lista del periodo: «Más reciente» (vacío, la de por defecto) y los periodos en común del par, con `elegido`. */
export function opcionesPeriodoExp(periodos: string[], elegido: string): string {
  return ['', ...periodos].map((v) => `<option value="${escExp(v)}"${v === elegido ? ' selected' : ''}>${v === '' ? 'Más reciente' : escExp(v)}</option>`).join('');
}

/**
 * Un par de la ficha del IPC (`clave`: «ultimo_dato» o «actualizacion»), con su texto y su fecha ISO (`campo`) en un
 * `<time>`; vacío si la ficha no lo trae bien formado.
 */
export function datoFichaExp(ficha: unknown, clave: string, campo: string, etiqueta: string): string {
  const d = (ficha as Record<string, Record<string, unknown> | undefined> | null)?.[clave];
  const [texto, iso] = [d?.texto, d?.[campo]];
  if (typeof texto !== 'string' || typeof iso !== 'string') return '';
  return `<div class="exp-ficha-par"><dt>${etiqueta}</dt><dd><time data-testid="explorador-${clave.replace('_', '-')}" datetime="${escExp(iso)}">${escExp(texto)}</time></dd></div>`;
}

/** Ficha del IPC bajo su fuente: el último dato (mes y año) y la fecha de actualización de su tabla; vacía si no trae ninguno. */
export function fichaHtmlExp(ficha: unknown): string {
  const pares = datoFichaExp(ficha, 'ultimo_dato', 'periodo', 'Último dato') + datoFichaExp(ficha, 'actualizacion', 'fecha', 'Actualización');
  return pares === '' ? '' : `<dl class="exp-ficha" data-testid="explorador-ficha">${pares}</dl>`;
}

/** Añade la ficha a la fuente del indicador `nombre` (al final de su elemento de la lista); sin esa fuente o sin ficha, igual. */
export function conFichaExp(html: string, nombre: string, ficha: unknown): string {
  const i = html.indexOf(`<span class="exp-fuente-nombre">${escExp(nombre)}</span>`);
  const extra = fichaHtmlExp(ficha);
  if (i < 0 || extra === '') return html;
  const fin = html.indexOf('</li>', i);
  return html.slice(0, fin) + extra + html.slice(fin);
}

/**
 * Con el IPC en el par y un gráfico dibujado (con sus fuentes), pide su ficha (`data/ipc-ficha.json`) y la pone bajo
 * su fuente; si no hay IPC o gráfico, no pide nada, y si la ficha no se puede leer, la vista queda igual.
 */
export function fichaExp(cargar: CargadorExp, p: PeticionExp, html: string): Promise<string> {
  if ((p.a !== 'ipc' && p.b !== 'ipc') || !html.includes('data-testid="explorador-fuente"')) return Promise.resolve(html);
  const nombre = p.a === 'ipc' ? p.nombreA : p.nombreB;
  return cargar('data/ipc-ficha.json').then(
    (f) => conFichaExp(html, nombre, f),
    () => html,
  );
}

/** Pinta en `salida` la vista del par si la petición sigue vigente; los fallos de carga se avisan. Resuelve si cargó bien. */
export function pintarExp(salida: ElementoExp, cargar: CargadorExp, p: PeticionExp): Promise<boolean> {
  return cruceParExp(cargar, p)
    .then((html) => fichaExp(cargar, p, html))
    .then((html) => {
      const t = p.territorio;
      if (p.vigente()) salida.innerHTML = t === undefined ? html : marcarTerritorioExp(html, t);
      return true;
    })
    .catch(() => {
      if (p.vigente()) salida.innerHTML = avisoExp('No se han podido cargar los datos del cruce.');
      return false;
    });
}

/**
 * Monta el Explorador: al cambiar cualquiera de los dos selectores (o el territorio o el periodo), pide los datos del par
 * y propone y dibuja el cruce (o avisa). Si lo elegido es lo mismo que lo último pedido (un `change` sin cambio real), no
 * se vuelve a pedir; tras un fallo de carga, sí. El periodo de la dirección (`search`) se pide si el par lo tiene; la lista
 * del periodo se rellena con los periodos en común del par (uno que no tiene pasa a «Más reciente»).
 */
export function montarExp(doc: DocExp, cargar: CargadorExp, orden: readonly string[], nombres: Record<string, string>, search?: string): void {
  const a = doc.getElementById('exp-a');
  const b = doc.getElementById('exp-b');
  const salida = doc.getElementById('exp-salida');
  if (a === null || b === null || salida === null) return;
  const terr = doc.getElementById('exp-territorio');
  const per = doc.getElementById('exp-periodo');
  let deseado = new URLSearchParams(search).get('periodo') ?? '';
  let vigente: object = {};
  let pedido: string | undefined;
  const actualizar = (): void => {
    const territorio = terr?.value;
    const par = `${a.value}|${b.value}|${territorio}|${deseado}`;
    if (par === pedido) return;
    pedido = par;
    const mio = {};
    vigente = mio;
    const alPeriodos = (ps: string[]): void => {
      if (per === null || mio !== vigente) return;
      deseado = ps.includes(deseado) ? deseado : '';
      per.innerHTML = opcionesPeriodoExp(ps, deseado);
    };
    const peticion = { a: a.value, b: b.value, nombreA: nombres[a.value] ?? a.value, nombreB: nombres[b.value] ?? b.value, orden, vigente: () => mio === vigente, periodo: deseado, territorio, alPeriodos };
    if (a.value === '' || b.value === '') {
      salida.innerHTML = avisoExp('Elige dos indicadores para compararlos.');
      return;
    }
    if (a.value === b.value) {
      salida.innerHTML = avisoExp('Elige dos indicadores distintos para compararlos.');
      return;
    }
    salida.innerHTML = cargandoExp();
    void pintarExp(salida, cargar, peticion).then((ok) => {
      if (!ok && mio === vigente) pedido = undefined;
    });
  };
  a.addEventListener('change', actualizar);
  b.addEventListener('change', actualizar);
  terr?.addEventListener('change', actualizar);
  per?.addEventListener('change', () => {
    deseado = per.value;
    actualizar();
  });
  actualizar();
}

/** Ventana mínima para leer y escribir la dirección (query, como la vista IPC). */
export interface VentanaExp {
  location: { pathname: string; search: string; hash: string };
  history: { pushState(estado: unknown, titulo: string, url: string): void };
}

/**
 * Indicadores de la dirección (`?indicadores=a,b`), uno por selector: el vacío («Ninguno») y los que existen en `validos` se
 * respetan; el que no existe (o está mal formado) pasa al de inicio de su selector y los demás se mantienen.
 */
export function indicadoresDeUrlExp(search: string, validos: string[], inicio: string[]): string[] {
  const partes = (new URLSearchParams(search).get('indicadores') ?? '').split(',');
  return inicio.map((defecto, i) => {
    const v = partes[i] ?? '';
    return v === '' || validos.includes(v) ? v : defecto;
  });
}

/**
 * Query con los indicadores elegidos (los vacíos, «Ninguno», no cuentan), conservando el resto de parámetros. Sin ninguno
 * queda `indicadores=` vacío: así se distingue de la dirección base, que abre con los indicadores de inicio.
 */
export function consultaIndicadoresExp(search: string, elegidos: string[]): string {
  const p = new URLSearchParams(search);
  p.set('indicadores', elegidos.filter((v) => v !== '').join(','));
  return `?${p.toString()}`;
}

/**
 * Territorio y periodo de la dirección: cada uno, si es uno de los suyos (`territorios`, `periodos`); si no existe o está mal
 * formado, el de por defecto (cadena vacía: «Todos» y «Más reciente»), sin tocar el otro.
 */
export function filtrosDeUrlExp(search: string, territorios: string[], periodos: string[]): { territorio: string; periodo: string } {
  return { territorio: valorDeUrlExp(search, 'territorio', territorios), periodo: valorDeUrlExp(search, 'periodo', periodos) };
}

/** Valor de `clave` en la dirección si es uno de `validos`; si no existe o está mal formado, el de por defecto (cadena vacía). */
export function valorDeUrlExp(search: string, clave: string, validos: string[]): string {
  const pedido = new URLSearchParams(search).get(clave);
  return validos.find((v) => v === pedido) ?? '';
}

/** Query con el territorio y el periodo elegidos (los vacíos, los de por defecto, no van), conservando el resto de parámetros. */
export function consultaFiltrosExp(search: string, territorio: string, periodo: string): string {
  const p = new URLSearchParams(search);
  for (const [clave, valor] of [['territorio', territorio], ['periodo', periodo]] as const) {
    p.delete(clave);
    if (valor !== '') p.set(clave, valor);
  }
  return `?${p.toString()}`;
}

/** Pone en la lista del territorio el de la dirección (uno que no existe deja «Todos») y escribe la dirección en cada cambio del territorio o del periodo. */
export function montarFiltrosUrlExp(doc: DocExp, win: VentanaExp, territorios: string[]): void {
  const terr = doc.getElementById('exp-territorio');
  const per = doc.getElementById('exp-periodo');
  if (terr === null || per === null) return;
  terr.value = valorDeUrlExp(win.location.search, 'territorio', territorios);
  const guardar = (): void => {
    const { pathname, search, hash } = win.location;
    win.history.pushState(null, '', `${pathname}${consultaFiltrosExp(search, terr.value, per.value)}${hash}`);
  };
  terr.addEventListener('change', guardar);
  per.addEventListener('change', guardar);
}

/**
 * Pone en los selectores los indicadores de la dirección (sin el parámetro, quedan los de inicio; los que falten, en
 * «Ninguno») y, al cambiar cualquiera, escribe la dirección sin recargar. Con `territorios`, también el territorio y el periodo.
 */
export function montarUrlExp(doc: DocExp, win: VentanaExp, validos: string[], territorios: string[]): void {
  montarFiltrosUrlExp(doc, win, territorios);
  const a = doc.getElementById('exp-a');
  const b = doc.getElementById('exp-b');
  if (a === null || b === null) return;
  if (new URLSearchParams(win.location.search).has('indicadores')) {
    const [ia, ib] = indicadoresDeUrlExp(win.location.search, validos, [a.value, b.value]);
    a.value = ia as string;
    b.value = ib as string;
  }
  const guardar = (): void => {
    const { pathname, search, hash } = win.location;
    win.history.pushState(null, '', `${pathname}${consultaIndicadoresExp(search, [a.value, b.value])}${hash}`);
  };
  a.addEventListener('change', guardar);
  b.addEventListener('change', guardar);
}

/** Casilla del Explorador: lo mínimo que usa el script. */
export interface CasillaExp {
  value: string;
  checked: boolean;
  addEventListener(tipo: 'change', f: () => void): void;
}

/** Los indicadores elegidos, en orden: primero los que ya mostraban los selectores (si siguen marcados) y luego el resto. */
export function ordenCasillasExp(marcados: string[], actuales: string[]): string[] {
  const previos = actuales.filter((v) => marcados.includes(v));
  return previos.concat(marcados.filter((v) => !previos.includes(v)));
}

/**
 * Casillas de los indicadores elegibles (`explorador-indicadores`): marcadas las de la dirección (o, sin ella, las de los
 * dos selectores). Marcar o desmarcar una pone los dos primeros elegidos en los selectores, añade exactamente una entrada al
 * historial y deja en la dirección todos los elegidos. Al cambiar un selector, las casillas pasan a ser sus dos indicadores.
 */
export function montarCasillasExp(doc: { getElementById(id: string): (ElementoExp & { dispatchEvent(e: Event): boolean }) | null; querySelectorAll(s: string): ArrayLike<CasillaExp> }, win: VentanaExp & { history: { replaceState(e: unknown, t: string, u: string): void } }, validos: string[]): void {
  const a = doc.getElementById('exp-a');
  const b = doc.getElementById('exp-b');
  const casillas = Array.from(doc.querySelectorAll('[data-testid="explorador-indicadores"] input'));
  if (a === null || b === null) return;
  const marcar = (lista: string[]): void => casillas.forEach((c) => (c.checked = lista.includes(c.value)));
  const deUrl = String(new URLSearchParams(win.location.search).get('indicadores')).split(',').filter((v) => validos.includes(v));
  marcar(win.location.search.includes('indicadores=') ? deUrl : [a.value, b.value]);
  const elegidos = (): string[] => ordenCasillasExp(casillas.filter((c) => c.checked).map((c) => c.value), [a.value, b.value]);
  let desdeCasilla = false;
  casillas.forEach((c) =>
    c.addEventListener('change', () => {
      const lista = elegidos();
      a.value = lista[0] ?? '';
      b.value = lista[1] ?? '';
      desdeCasilla = true;
      try {
        a.dispatchEvent(new Event('change'));
      } finally {
        desdeCasilla = false;
      }
      const { pathname, search, hash } = win.location;
      win.history.replaceState(null, '', `${pathname}${consultaIndicadoresExp(search, lista)}${hash}`);
    }),
  );
  const alCambiarSelector = (): void => {
    if (!desdeCasilla) marcar([a.value, b.value]);
  };
  a.addEventListener('change', alCambiarSelector);
  b.addEventListener('change', alCambiarSelector);
}

/** Funciones del script, en orden. */
export const EXPLORADOR_FUNCTIONS = [escExp, cifraExp, posExp, avisoExp, pocosDatosExp, cargandoExp, puntoExp, graficoExp, pearsonExp, textoRExp, fuerzaExp, enFraseExp, fraseExp, chartBaseExp, partirFuenteExp, fuentesExp, fuentesHtmlExp, tablaDatosExp, marcaPuntoExp, propuestaExp, propuestaLineasExp, vistaExp, lineaExp, graficoLineasExp, leyendaLineasExp, tablaLineasExp, vistaLineasExp, filaLineasExp, periodosExp, crucesExp, parExp, rutaParExp, lectorExp, decidirExp, dispersableExp, frescoExp, cruceParExp, datoFichaExp, fichaHtmlExp, conFichaExp, fichaExp, pintarExp, elegidoExp, marcarTerritorioExp, opcionesPeriodoExp, montarExp, indicadoresDeUrlExp, consultaIndicadoresExp, filtrosDeUrlExp, valorDeUrlExp, consultaFiltrosExp, montarFiltrosUrlExp, montarUrlExp, ordenCasillasExp, montarCasillasExp];
