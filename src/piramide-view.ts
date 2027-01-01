import type { Piramide } from './piramide.js';
import { avisoFallo, dmy, leerEstado } from './relaciones-view.js';

/**
 * Pirámide de población de «Relaciones»: un script propio (/piramide.js) que pide la consulta «piramide» al propio sitio y
 * dibuja con CSS (cada barra es un elemento con su ancho proporcional al valor). Las funciones se publican tal cual en el
 * script (ver `scriptOf`), por eso no usan nada de fuera: solo otras funciones de la misma lista.
 */

/** Lo que el script recibe al arrancar: la hoja, la ruta de los datos y los años no cambian entre páginas. */
export interface PiezasPiramide {
  estilo: string;
  url: string;
  /** España y las comunidades autónomas del selector de territorio. */
  territorios: PirTerritorio[];
  /** Web estática: cada territorio y par de años es un fichero fijo (data/piramide/<territorio>/<año1>-<año2>.json). */
  fijos?: boolean;
}

/** Documento mínimo que usa el montaje. */
export interface PirDoc {
  querySelector(selector: string): PirNodo | null;
  head: { insertAdjacentHTML(position: 'beforeend', html: string): void };
  body: unknown;
}

export interface PirNodo {
  innerHTML: string;
  querySelector(selector: string): PirEl | null;
  insertAdjacentHTML(position: 'beforeend', html: string): void;
  setAttribute?(name: string, value: string): void;
}

/** Observador de cambios del documento (MutationObserver) que usa el montaje para esperar a la sección de la portada. */
export interface PirObservador {
  observe(target: unknown, options: { childList: boolean; subtree: boolean }): void;
  disconnect(): void;
}

export interface PirWin {
  MutationObserver: new (callback: () => void) => PirObservador;
  location?: { search: string; pathname: string; hash: string };
  history?: { pushState(state: unknown, title: string, url: string): void };
}

/** Elemento del DOM que usa la interacción de la pirámide. */
export interface PirEvento {
  target: unknown;
  key?: string;
  pointerType?: string;
  relatedTarget?: unknown;
  preventDefault(): void;
}

export interface PirEl {
  innerHTML: string;
  value: string;
  offsetWidth: number;
  style: { width: string };
  querySelector(selector: string): PirEl | null;
  querySelectorAll(selector: string): ArrayLike<PirEl>;
  closest(selector: string): PirEl | null;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  addEventListener(type: string, listener: (e: PirEvento) => void): void;
  contains(other: unknown): boolean;
  focus(): void;
}

/** Número con separador de miles español. */
export function pirNum(v: number): string {
  const s = String(Math.round(v));
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0 && s[i - 1] !== '-') out += '.';
    out += s[i];
  }
  return out;
}

/** Valor más grande de las dos series de los dos años: la escala común de todas las barras. */
export function pirMax(d: Piramide): number {
  return Math.max(1, ...d.grupos.flatMap((g) => [...g.hombres, ...g.mujeres]));
}

/** Ancho de una barra como porcentaje de la mitad de la pirámide. */
export function pirPct(v: number, max: number): string {
  return `${((v / max) * 100).toFixed(3)}%`;
}

/** Texto sin caracteres de marcado (las etiquetas vienen de un fichero). */
export function pirTexto(t: unknown): string {
  return String(t).replace(/[<>&"']/g, '');
}

/** Un lado de una fila: el contorno del primer año y la barra del último, con su marca de prueba (`sexo`: hombres o mujeres). */
export function pirLado(g: { grupo: string; valores: [number, number] }, ctx: { sexo: string; max: number; clase: string; anios: [number, number] }): string {
  const nombre = ctx.sexo === 'hombres' ? 'Hombres' : 'Mujeres';
  const etiqueta = `${nombre}, ${pirTexto(g.grupo)}: ${pirNum(g.valores[1])} personas`;
  return (
    `<div class="pir-lado ${ctx.clase}">` +
    `<span class="pir-contorno" data-testid="pyramid-bar" data-sexo="${ctx.sexo}" data-anio="${ctx.anios[0]}" style="width:${pirPct(g.valores[0], ctx.max)}"></span>` +
    `<span class="pir-barra" data-testid="pyramid-bar" data-sexo="${ctx.sexo}" data-anio="${ctx.anios[1]}" style="width:${pirPct(g.valores[1], ctx.max)}" role="img" aria-label="${etiqueta}"></span></div>`
  );
}

/** Una fila: hombres a la izquierda, la etiqueta del grupo en el centro y mujeres a la derecha. */
export function pirFila(g: Piramide['grupos'][number], max: number, anios: [number, number]): string {
  const grupo = pirTexto(g.grupo);
  const cifras = `data-h0="${g.hombres[0]}" data-m0="${g.mujeres[0]}" data-h1="${g.hombres[1]}" data-m1="${g.mujeres[1]}"`;
  return (
    `<div class="pir-fila" tabindex="-1" role="group" aria-label="Grupo de edad ${grupo}" data-testid="piramide-grupo-${grupo}" data-grupo="${grupo}" ${cifras}>` +
    pirLado({ grupo: g.grupo, valores: g.hombres }, { sexo: 'hombres', max, clase: 'pir-izq', anios }) +
    ' ' +
    `<span class="pir-edad" data-testid="piramide-etiqueta-edad">${pirTexto(g.grupo)}</span>` +
    ' ' +
    pirLado({ grupo: g.grupo, valores: g.mujeres }, { sexo: 'mujeres', max, clase: 'pir-der', anios }) +
    '</div>'
  );
}

/** Leyenda: el último año con la marca de barra y el primero con la de contorno. */
export function pirLeyenda(anios: [number, number]): string {
  return (
    '<ul class="pir-leyenda" data-testid="pyramid-legend">' +
    `<li class="pir-entrada" data-testid="piramide-leyenda-entrada"><span class="pir-marca pir-marca-barra" data-testid="piramide-leyenda-marca-barra"></span>${anios[1]}</li> ` +
    `<li class="pir-entrada" data-testid="piramide-leyenda-entrada"><span class="pir-marca pir-marca-contorno" data-testid="piramide-leyenda-marca-contorno"></span>${anios[0]}</li></ul>`
  );
}

/** Grupo más poblado (hombres + mujeres) de un año (`i`: 0 el primero, 1 el último); en un empate, el de menor edad. */
export function pirMayor(d: Piramide, i: 0 | 1): string {
  let mejor = '';
  let max = -1;
  for (const g of d.grupos) {
    const total = g.hombres[i] + g.mujeres[i];
    if (total > max) {
      max = total;
      mejor = g.grupo;
    }
  }
  return mejor;
}

/** Frase de conclusión: compara el grupo de edad más poblado de los dos años. */
export function pirFrase(d: Piramide): string {
  const a = pirMayor(d, 0);
  const b = pirMayor(d, 1);
  const t = pirTexto(d.territorio);
  if (a === b) return `En ${t}, en ${d.anios[0]} y en ${d.anios[1]} el grupo más poblado es el mismo, ${pirTexto(a)}: no cambia.`;
  return `En ${t}, en ${d.anios[1]} el grupo más poblado es ${pirTexto(b)}, frente a ${pirTexto(a)} en ${d.anios[0]}.`;
}

/** Línea de fuente: la Estadística Continua de Población del INE, con enlace a una página de ine.es. */
export function pirFuente(d: Piramide): string {
  const ok = /^https:\/\/([a-z0-9-]+\.)*ine\.es(\/|$)/.test(d.fuente_url);
  const url = ok ? pirTexto(d.fuente_url) : 'https://www.ine.es/';
  return `<p class="pir-fuente" data-testid="pyramid-source">Fuente: INE, <a href="${url}">Estadística Continua de Población</a>.</p>`;
}

/** Fila de la tabla accesible: cabecera de fila con el grupo y cuatro celdas de población. */
export function pirFilaTabla(g: Piramide['grupos'][number]): string {
  const celdas = [g.hombres[0], g.mujeres[0], g.hombres[1], g.mujeres[1]].map((v) => `<td>${pirNum(v)}</td>`).join('');
  return `<tr><th scope="row">${pirTexto(g.grupo)}</th>${celdas}</tr>`;
}

/** Tabla accesible con los mismos valores que el gráfico: hombres y mujeres del primer y del último año. */
export function pirTabla(d: Piramide): string {
  const cols = [`Hombres ${d.anios[0]}`, `Mujeres ${d.anios[0]}`, `Hombres ${d.anios[1]}`, `Mujeres ${d.anios[1]}`];
  const cab = cols.map((c) => `<th scope="col">${c}</th>`).join('');
  return (
    '<div class="pir-tabla-caja"><table class="pir-tabla" data-testid="pyramid-table">' +
    `<caption>Población por grupo de edad y sexo, ${pirTexto(d.territorio)}, ${d.anios[0]} y ${d.anios[1]}</caption>` +
    `<thead><tr><th scope="col">Grupo de edad</th>${cab}</tr></thead><tbody>${d.grupos.map(pirFilaTabla).join('')}</tbody></table></div>`
  );
}

/** Territorios del selector: nombre y trozo de ruta de su consulta. */
export interface PirTerritorio {
  nombre: string;
  slug: string;
}

/** Lo elegido en los selectores. */
export interface PirSeleccion {
  slug: string;
  anios: [number, number];
}

/** Opción de un selector; la elegida va marcada y la que dejaría los dos años iguales, deshabilitada. */
export function pirOpcion(valor: string, texto: string, estado: { elegida: boolean; bloqueada: boolean }): string {
  return `<option value="${pirTexto(valor)}"${estado.elegida ? ' selected' : ''}${estado.bloqueada ? ' disabled' : ''}>${pirTexto(texto)}</option>`;
}

/** Selector de año: todos los años disponibles, sin la opción del otro selector. */
export function pirSelectAnio(id: string, etiqueta: string, ctx: { disponibles: number[]; elegido: number; otro: number }): string {
  const opciones = ctx.disponibles.map((a) => pirOpcion(String(a), String(a), { elegida: a === ctx.elegido, bloqueada: a === ctx.otro })).join('');
  return `<label class="pir-campo">${etiqueta}<select class="pir-select" data-testid="${id}">${opciones}</select></label>`;
}

/** Los tres selectores: territorio, año de inicio y año final. */
export function pirControles(territorios: PirTerritorio[], disponibles: number[], sel: PirSeleccion): string {
  const lista = territorios.map((t) => pirOpcion(t.slug, t.nombre, { elegida: t.slug === sel.slug, bloqueada: false })).join('');
  return (
    '<div class="pir-controles" role="group" aria-label="Elegir territorio y años" data-testid="filtros-piramide">' +
    `<label class="pir-campo" data-testid="filtro-cambio-piramide">Territorio<select class="pir-select" data-testid="filtro-territorio">${lista}</select></label>` +
    pirSelectAnio('filtro-tramo', 'Año de inicio', { disponibles, elegido: sel.anios[0], otro: sel.anios[1] }) +
    pirSelectAnio('filtro-periodo', 'Año final', { disponibles, elegido: sel.anios[1], otro: sel.anios[0] }) +
    '</div>'
  );
}

/** Lo que cambia con la selección: título, pirámide con sus títulos de lado, filas y leyenda, conclusión, fuente y tabla. */
export function pirDatos(d: Piramide, avisos: string[]): string {
  const max = pirMax(d);
  const lados = '<div class="pir-lados" aria-hidden="true"><span class="pir-izq">Hombres</span> <span></span> <span class="pir-der">Mujeres</span></div>';
  const filas = d.grupos
    .slice()
    .reverse()
    .map((g) => pirFila(g, max, d.anios))
    .join(' ');
  const notas = avisos.map((t) => `<div data-testid="notice-last-good"><p class="pir-aviso notice" role="status" data-testid="data-warning">${pirTexto(t)}</p></div>`).join('');
  const territorio = pirTexto(d.territorio);
  return (
    `<div data-testid="pyramid-chart"><h3>Población por sexo y edad, ${territorio}, ${d.anios[0]} y ${d.anios[1]}</h3>` +
    `<p class="oc-sub">Personas por grupo de edad de 5 años: ${d.anios[1]} en barras y ${d.anios[0]} como contorno.</p>` +
    `<div data-testid="population-pyramid" role="figure" aria-label="Pirámide de población de ${territorio}: ${d.anios[1]} en barras y ${d.anios[0]} como contorno" data-anio1="${d.anios[0]}" data-anio2="${d.anios[1]}">` +
    '<div class="pir-detalle" data-testid="piramide-detalle" role="status" aria-live="polite"></div>' +
    `<div class="pir" data-testid="piramide">${lados} ${filas} ${pirLeyenda(d.anios)}</div></div></div>${notas}` +
    `<p class="pir-conclusion" data-testid="pyramid-conclusion">${pirFrase(d)}</p>${pirFuente(d)}${pirTabla(d)}`
  );
}

/** Bloque completo: los selectores y, debajo, los datos de la selección (la parte que se sustituye al cambiarla). */
export function pirHtml(d: Piramide, avisos: string[], territorios: PirTerritorio[] = [{ nombre: 'España', slug: 'espana' }], slug = 'espana'): string {
  const disponibles = d.anios_disponibles ?? d.anios;
  return `<div class="oc-bloque pir-bloque" data-testid="piramide-bloque">${pirControles(territorios, disponibles, { slug, anios: d.anios })}<div class="pir-datos" data-testid="piramide-datos">${pirDatos(d, avisos)}</div></div>`;
}

/** Un valor del recuadro de detalle: sexo, año y cifra entera completa. */
export function pirValor(sexo: string, anio: string | null, cifra: string | null): string {
  return `<li class="pir-valor" data-testid="piramide-valor">${sexo} ${anio}: <strong class="pir-cifra" data-testid="piramide-cifra">${pirNum(Number(cifra))}</strong> personas</li>`;
}

/** Recuadro de detalle de un grupo: hombres y mujeres del año en barras y del año en contorno. */
export function pirDetalle(fila: PirEl, anios: [string | null, string | null]): string {
  const v = (s: string, i: 0 | 1): string => pirValor(s === 'h' ? 'Hombres' : 'Mujeres', anios[i], fila.getAttribute('data-' + s + i));
  return `<p class="pir-detalle-grupo">Grupo ${fila.getAttribute('data-grupo')}</p><ul class="pir-valores">${v('h', 1)}${v('m', 1)}${v('h', 0)}${v('m', 0)}</ul>`;
}

/** Resalta `fila` (o ninguna) y muestra sus cuatro valores en el recuadro. */
export function pirMarcar(raiz: PirEl, fila: PirEl | null): void {
  const filas = raiz.querySelectorAll('.pir-fila');
  for (let i = 0; i < filas.length; i++) (filas[i] as PirEl).removeAttribute('data-highlighted');
  const caja = (raiz.closest('[data-anio1]') ?? raiz).querySelector('.pir-detalle');
  if (fila !== null) fila.setAttribute('data-highlighted', 'true');
  if (caja === null) return;
  const fig = raiz.closest('[data-anio1]');
  caja.innerHTML = fila === null || fig === null ? '' : pirDetalle(fila, [fig.getAttribute('data-anio1'), fig.getAttribute('data-anio2')]);
}

/** Fila a la que pertenece el objetivo de un evento. */
export function pirFilaDe(e: PirEvento): PirEl | null {
  return (e.target as PirEl).closest('.pir-fila');
}

/** Flechas: arriba y derecha van al grupo de más edad (la fila de arriba); abajo e izquierda, al de menos. */
export function pirPaso(tecla: string | undefined): number {
  if (tecla === 'ArrowUp' || tecla === 'ArrowRight') return -1;
  if (tecla === 'ArrowDown' || tecla === 'ArrowLeft') return 1;
  return 0;
}

/** Conecta ratón, dedo y teclado: resalta el grupo señalado y muestra sus valores; el foco se mueve con las flechas. */
export function pirInteractuar(raiz: PirEl): void {
  const filas = raiz.querySelectorAll('.pir-fila');
  if (filas.length > 0) (filas[0] as PirEl).setAttribute('tabindex', '0');
  const activar = (e: PirEvento): void => pirMarcar(raiz, pirFilaDe(e));
  raiz.addEventListener('pointerover', activar);
  raiz.addEventListener('pointerdown', activar);
  raiz.addEventListener('click', activar);
  raiz.addEventListener('focusin', (e) => {
    for (let i = 0; i < filas.length; i++) (filas[i] as PirEl).setAttribute('tabindex', '-1');
    pirFilaDe(e)?.setAttribute('tabindex', '0');
    activar(e);
  });
  raiz.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'touch') pirMarcar(raiz, null);
  });
  raiz.addEventListener('focusout', (e) => {
    if (!raiz.contains(e.relatedTarget)) pirMarcar(raiz, null);
  });
  raiz.addEventListener('keydown', (e) => {
    const paso = pirPaso(e.key);
    const actual = pirFilaDe(e);
    if (paso === 0 || actual === null) return;
    let i = 0;
    while (filas[i] !== actual) i++;
    const destino = filas[i + paso];
    e.preventDefault();
    if (destino === undefined) return;
    destino.focus();
  });
}

/** Aviso de la página cuando no se pueden cargar los datos. */
export function pirError(): string {
  return '<div class="pir-error" data-testid="mensaje-error"><p class="pir-aviso notice" role="status" data-testid="data-warning">No se han podido cargar los datos de población.</p></div>';
}

/** Dónde va la pirámide: su hueco en «Relaciones», o la tarjeta de la sección «Relaciones» de la portada. */
export function pirSitio(doc: PirDoc): PirNodo | null {
  return doc.querySelector('#relaciones-piramide') ?? doc.querySelector('#relaciones .oc-card');
}

/** Devuelve su sitio ya, o espera a que aparezca la sección de la portada (la crean otros scripts, en cualquier orden). */
export function pirEsperar(doc: PirDoc, win: PirWin): Promise<PirNodo> {
  const ya = pirSitio(doc);
  if (ya !== null) return Promise.resolve(ya);
  return new Promise((resolve) => {
    const obs = new win.MutationObserver(() => {
      const sitio = pirSitio(doc);
      if (sitio === null) return;
      obs.disconnect();
      resolve(sitio);
    });
    obs.observe(doc.body, { childList: true, subtree: true });
  });
}

/** Anchos (en %) de todas las barras y contornos de la zona, en orden. */
export function pirAnchos(zona: PirEl): string[] {
  const barras = zona.querySelectorAll('.pir-barra, .pir-contorno');
  return Array.from(barras, (b) => b.style.width);
}

/**
 * Anima las barras de la zona desde los anchos de `antes` (0% si no había) hasta los suyos: las deja en el origen, fuerza el
 * cálculo de estilos y las pasa al destino; la hoja decide la transición (nada si se pide menos movimiento).
 */
export function pirAnimar(zona: PirEl, antes: string[]): void {
  const barras = Array.from(zona.querySelectorAll('.pir-barra, .pir-contorno'));
  const pares = barras.map((b) => ({ b, destino: b.style.width }));
  pares.forEach(({ b }, i) => {
    b.style.width = antes[i] ?? '0%';
  });
  pirReflujo(zona);
  pares.forEach(({ b, destino }) => {
    b.style.width = destino;
  });
}

/** Lee el ancho del elemento: obliga al navegador a aplicar los anchos de partida antes de los de destino. */
export function pirReflujo(el: PirEl): number {
  return el.offsetWidth;
}

/** Dirección de la consulta de un territorio (y de dos años, si se dan). */
export function pirUrl(base: string, slug: string, anios: [number, number] | null): string {
  const ruta = base.replace(/espana\.json$/, slug + '.json');
  return anios === null ? ruta : ruta + '?anio1=' + anios[0] + '&anio2=' + anios[1];
}

/** Fichero fijo (sin parámetros) de la pirámide de un territorio y dos años: el que publica la web estática. */
export function pirUrlFija(base: string, slug: string, anios: [number, number]): string {
  return pirUrl(base, slug + '/' + anios[0] + '-' + anios[1], null);
}

/** Pirámide de una selección: en la web estática (que no lee los parámetros de la consulta), su fichero fijo; si no, la consulta. */
export function pirCargar(ctl: PirControl, sel: PirSeleccion): Promise<{ datos: Piramide; estado: unknown }> {
  return ctl.load(ctl.piezas.fijos === true ? pirUrlFija(ctl.piezas.url, sel.slug, sel.anios) : pirUrl(ctl.piezas.url, sel.slug, sel.anios));
}

/** Valor de uno de los selectores del bloque. */
export function pirValorDe(bloque: PirEl, id: string): string {
  return String(bloque.querySelector(`[data-testid="${id}"]`)?.value);
}

/** Lo elegido ahora en los tres selectores. */
export function pirLeer(bloque: PirEl): PirSeleccion {
  return { slug: pirValorDe(bloque, 'filtro-territorio'), anios: [Number(pirValorDe(bloque, 'filtro-tramo')), Number(pirValorDe(bloque, 'filtro-periodo'))] };
}

/** Deshabilita en un selector de año la opción que es el año del otro. */
export function pirBloquear(select: PirEl | null, otro: number): void {
  if (select === null) return;
  const opciones = select.querySelectorAll('option');
  for (let i = 0; i < opciones.length; i++) {
    const o = opciones[i] as PirEl;
    if (o.getAttribute('value') === String(otro)) o.setAttribute('disabled', '');
    else o.removeAttribute('disabled');
  }
}

/** Pone la zona de datos: sustituye su contenido, anima las barras desde las que había e interactúa con la nueva pirámide. */
export function pirPintar(zona: PirEl, html: string): void {
  const antes = pirAnchos(zona);
  zona.innerHTML = html;
  pirAnimar(zona, antes);
  const raiz = zona.querySelector('[data-testid="piramide"]');
  if (raiz !== null) pirInteractuar(raiz);
}

/** Lo que necesitan los selectores para cambiar la pirámide. */
export interface PirControl {
  bloque: PirEl;
  piezas: PiezasPiramide;
  load: (url: string) => Promise<{ datos: Piramide; estado: unknown }>;
  /** Número de la última petición: una respuesta de otra anterior se descarta. */
  n: number;
  /** Ventana, para escribir los filtros en la dirección (sin ella no se toca la dirección). */
  win?: PirWin;
}

/** Descarga la selección actual y la pone; si falla, pone el aviso de la capa de datos (los selectores siguen operativos). */
export async function pirElegir(ctl: PirControl): Promise<void> {
  const sel = pirLeer(ctl.bloque);
  pirBloquear(ctl.bloque.querySelector('[data-testid="filtro-tramo"]'), sel.anios[1]);
  pirBloquear(ctl.bloque.querySelector('[data-testid="filtro-periodo"]'), sel.anios[0]);
  const zona = ctl.bloque.querySelector('[data-testid="piramide-datos"]');
  if (zona === null || sel.anios[0] === sel.anios[1]) return;
  const n = ++ctl.n;
  let html: string;
  let servida: Piramide | null = null;
  try {
    const { datos, estado } = await pirCargar(ctl, sel);
    const s = leerEstado(estado);
    html = pirDatos(datos, s === null ? [] : avisoFallo(s));
    servida = datos;
  } catch {
    html = pirError();
  }
  if (n !== ctl.n) return;
  if (servida !== null) pirRellenar(ctl.bloque, servida.anios_disponibles ?? servida.anios, sel.anios);
  pirPintar(zona, html);
}

/** Opciones de los dos selectores de año con los años servidos: los elegidos marcados y el del otro selector, deshabilitado. */
export function pirRellenar(bloque: PirEl, disponibles: number[], anios: [number, number]): void {
  ['filtro-tramo', 'filtro-periodo'].forEach((id, i) => {
    const select = bloque.querySelector(`[data-testid="${id}"]`);
    if (select === null) return;
    select.innerHTML = disponibles.map((a) => pirOpcion(String(a), String(a), { elegida: a === anios[i], bloqueada: a === anios[1 - i] })).join('');
  });
}

/** Escribe en la dirección el territorio, el periodo (año final) y el tramo (año de inicio) elegidos, conservando el resto, sin recargar. */
export function pirGuardar(win: PirWin | undefined, sel: PirSeleccion, territorios: PirTerritorio[]): void {
  if (win === undefined || win.location === undefined || win.history === undefined) return;
  const p = new URLSearchParams(win.location.search);
  p.set('territorio', (territorios.find((t) => t.slug === sel.slug) ?? { nombre: sel.slug }).nombre);
  p.set('periodo', String(sel.anios[1]));
  p.set('tramo', String(sel.anios[0]));
  win.history.pushState(null, '', win.location.pathname + '?' + p.toString() + win.location.hash);
}

/** Selección pedida por la dirección (el territorio por su nombre o por el valor de su opción; los valores que no existen se ignoran) si difiere de la de partida; si no, null. */
export function pirDeUrl(search: string, territorios: PirTerritorio[], datos: Piramide): PirSeleccion | null {
  const p = new URLSearchParams(search);
  const disponibles = datos.anios_disponibles ?? datos.anios;
  const pedido = p.get('territorio');
  const slug = territorios.find((t) => t.nombre === pedido || t.slug === pedido)?.slug ?? 'espana';
  const valido = (clave: string, defecto: number): number => (disponibles.includes(Number(p.get(clave))) ? Number(p.get(clave)) : defecto);
  const anios: [number, number] = [valido('tramo', datos.anios[0]), valido('periodo', datos.anios[1])];
  if (slug === 'espana' && anios[0] === datos.anios[0] && anios[1] === datos.anios[1]) return null;
  return anios[0] === anios[1] ? null : { slug, anios };
}

/** Aplica a los selectores la selección de la dirección y descarga esa pirámide. */
export function pirAplicarUrl(ctl: PirControl, datos: Piramide): void {
  const search = ctl.win?.location?.search;
  if (search === undefined) return;
  const sel = pirDeUrl(search, ctl.piezas.territorios, datos);
  if (sel === null) return;
  const territorio = ctl.bloque.querySelector('[data-testid="filtro-territorio"]');
  if (territorio !== null) territorio.value = sel.slug;
  pirRellenar(ctl.bloque, datos.anios_disponibles ?? datos.anios, sel.anios);
  void pirElegir(ctl);
}

/** Conecta los tres selectores con la pirámide y con la dirección de la página. */
export function pirEscuchar(ctl: PirControl): void {
  for (const id of ['filtro-territorio', 'filtro-tramo', 'filtro-periodo']) {
    ctl.bloque.querySelector('[data-testid="' + id + '"]')?.addEventListener('change', () => {
      pirGuardar(ctl.win, pirLeer(ctl.bloque), ctl.piezas.territorios);
      void pirElegir(ctl);
    });
  }
}

/** Pone la pirámide en su sitio con los datos de `load` (que guarda el estado de la descarga en `estado`). */
export async function montarPiramide(doc: PirDoc, piezas: PiezasPiramide, load: (url: string) => Promise<{ datos: Piramide; estado: unknown }>, win: PirWin): Promise<void> {
  const sitio = await pirEsperar(doc, win);
  sitio.setAttribute?.('data-testid', 'vista-principal');
  doc.head.insertAdjacentHTML('beforeend', piezas.estilo);
  try {
    const { datos, estado } = await load(piezas.url);
    const s = leerEstado(estado);
    sitio.insertAdjacentHTML('beforeend', pirHtml(datos, s === null ? [] : avisoFallo(s), piezas.territorios));
    const bloque = sitio.querySelector('[data-testid="piramide-bloque"]');
    if (bloque === null) return;
    const zona = bloque.querySelector('[data-testid="piramide-datos"]');
    if (zona === null) return;
    pirAnimar(zona, []);
    const raiz = zona.querySelector('[data-testid="piramide"]');
    if (raiz !== null) pirInteractuar(raiz);
    const ctl = { bloque, piezas, load, n: 0, win };
    pirEscuchar(ctl);
    pirAplicarUrl(ctl, datos);
  } catch {
    sitio.insertAdjacentHTML('beforeend', pirError());
  }
}

/** Funciones del script, en orden. */
export const PIRAMIDE_FUNCTIONS = [dmy, leerEstado, avisoFallo, pirNum, pirMax, pirPct, pirTexto, pirLado, pirFila, pirLeyenda, pirMayor, pirFrase, pirFuente, pirFilaTabla, pirTabla, pirOpcion, pirSelectAnio, pirControles, pirDatos, pirHtml, pirValor, pirDetalle, pirMarcar, pirFilaDe, pirPaso, pirInteractuar, pirError, pirSitio, pirEsperar, pirAnchos, pirReflujo, pirAnimar, pirUrl, pirUrlFija, pirCargar, pirValorDe, pirLeer, pirBloquear, pirPintar, pirRellenar, pirElegir, pirGuardar, pirDeUrl, pirAplicarUrl, pirEscuchar, montarPiramide];

/** Lector: guarda el estado de la descarga junto al cuerpo (no hay estado global que otra petición pueda pisar). */
export const PIRAMIDE_LOADER = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json().then(function(j){return{datos:j,estado:r.headers.get('x-ipc-estado')}})})}";
