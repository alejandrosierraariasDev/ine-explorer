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
}

/** Observador de cambios del documento (MutationObserver) que usa el montaje para esperar a la sección de la portada. */
export interface PirObservador {
  observe(target: unknown, options: { childList: boolean; subtree: boolean }): void;
  disconnect(): void;
}

export interface PirWin {
  MutationObserver: new (callback: () => void) => PirObservador;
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
export function pirLado(g: { grupo: string; valores: [number, number] }, ctx: { sexo: string; max: number; clase: string }): string {
  const nombre = ctx.sexo === 'hombres' ? 'Hombres' : 'Mujeres';
  const etiqueta = `${nombre}, ${pirTexto(g.grupo)}: ${pirNum(g.valores[1])} personas`;
  return (
    `<div class="pir-lado ${ctx.clase}">` +
    `<span class="pir-contorno" data-testid="piramide-contorno-${ctx.sexo}" style="width:${pirPct(g.valores[0], ctx.max)}"></span>` +
    `<span class="pir-barra" data-testid="piramide-barra-${ctx.sexo}" style="width:${pirPct(g.valores[1], ctx.max)}" role="img" aria-label="${etiqueta}"></span></div>`
  );
}

/** Una fila: hombres a la izquierda, la etiqueta del grupo en el centro y mujeres a la derecha. */
export function pirFila(g: Piramide['grupos'][number], max: number): string {
  const grupo = pirTexto(g.grupo);
  const cifras = `data-h0="${g.hombres[0]}" data-m0="${g.mujeres[0]}" data-h1="${g.hombres[1]}" data-m1="${g.mujeres[1]}"`;
  return (
    `<div class="pir-fila" tabindex="-1" role="group" aria-label="Grupo de edad ${grupo}" data-testid="piramide-grupo-${grupo}" data-grupo="${grupo}" ${cifras}>` +
    pirLado({ grupo: g.grupo, valores: g.hombres }, { sexo: 'hombres', max, clase: 'pir-izq' }) +
    ' ' +
    `<span class="pir-edad" data-testid="piramide-etiqueta-edad">${pirTexto(g.grupo)}</span>` +
    ' ' +
    pirLado({ grupo: g.grupo, valores: g.mujeres }, { sexo: 'mujeres', max, clase: 'pir-der' }) +
    '</div>'
  );
}

/** Leyenda: el último año con la marca de barra y el primero con la de contorno. */
export function pirLeyenda(anios: [number, number]): string {
  return (
    '<ul class="pir-leyenda" data-testid="piramide-leyenda">' +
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
  if (a === b) return `En ${d.anios[0]} y en ${d.anios[1]} el grupo más poblado es el mismo, ${pirTexto(a)}: no cambia.`;
  return `En ${d.anios[1]} el grupo más poblado es ${pirTexto(b)}, frente a ${pirTexto(a)} en ${d.anios[0]}.`;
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
    '<caption>Población por grupo de edad y sexo, datos de la pirámide de población de España</caption>' +
    `<thead><tr><th scope="col">Grupo de edad</th>${cab}</tr></thead><tbody>${d.grupos.map(pirFilaTabla).join('')}</tbody></table></div>`
  );
}

/** Bloque completo: título, pirámide con sus títulos de lado, filas y leyenda, y la fuente. */
export function pirHtml(d: Piramide, avisos: string[]): string {
  const max = pirMax(d);
  const lados = '<div class="pir-lados" aria-hidden="true"><span class="pir-izq">Hombres</span> <span></span> <span class="pir-der">Mujeres</span></div>';
  const filas = d.grupos
    .slice()
    .reverse()
    .map((g) => pirFila(g, max))
    .join(' ');
  const notas = avisos.map((t) => `<p class="pir-aviso notice" role="status">${pirTexto(t)}</p>`).join('');
  return (
    '<div class="oc-bloque pir-bloque" data-testid="piramide-bloque"><h3>Población por sexo y edad, España</h3>' +
    `<p class="oc-sub">Personas por grupo de edad de 5 años: ${d.anios[1]} en barras y ${d.anios[0]} como contorno.</p>` +
    `<div data-testid="population-pyramid" role="figure" aria-label="Pirámide de población de España: ${d.anios[1]} en barras y ${d.anios[0]} como contorno" data-anio1="${d.anios[0]}" data-anio2="${d.anios[1]}">` +
    '<div class="pir-detalle" data-testid="piramide-detalle" role="status" aria-live="polite"></div>' +
    `<div class="pir" data-testid="piramide">${lados} ${filas} ${pirLeyenda(d.anios)}</div></div>${notas}` +
    `<p class="pir-conclusion" data-testid="pyramid-conclusion">${pirFrase(d)}</p>${pirFuente(d)}${pirTabla(d)}</div>`
  );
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
  return '<p class="pir-aviso notice" role="status" data-testid="piramide-aviso">No se han podido cargar los datos de población.</p>';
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

/** Pone la pirámide en su sitio con los datos de `load` (que guarda el estado de la descarga en `estado`). */
export async function montarPiramide(doc: PirDoc, piezas: PiezasPiramide, load: (url: string) => Promise<{ datos: Piramide; estado: unknown }>, win: PirWin): Promise<void> {
  const sitio = await pirEsperar(doc, win);
  doc.head.insertAdjacentHTML('beforeend', piezas.estilo);
  try {
    const { datos, estado } = await load(piezas.url);
    const s = leerEstado(estado);
    sitio.insertAdjacentHTML('beforeend', pirHtml(datos, s === null ? [] : avisoFallo(s)));
    const raiz = sitio.querySelector('[data-testid="piramide"]');
    if (raiz !== null) pirInteractuar(raiz);
  } catch {
    sitio.insertAdjacentHTML('beforeend', pirError());
  }
}

/** Funciones del script, en orden. */
export const PIRAMIDE_FUNCTIONS = [dmy, leerEstado, avisoFallo, pirNum, pirMax, pirPct, pirTexto, pirLado, pirFila, pirLeyenda, pirMayor, pirFrase, pirFuente, pirFilaTabla, pirTabla, pirHtml, pirValor, pirDetalle, pirMarcar, pirFilaDe, pirPaso, pirInteractuar, pirError, pirSitio, pirEsperar, montarPiramide];

/** Lector: guarda el estado de la descarga junto al cuerpo (no hay estado global que otra petición pueda pisar). */
export const PIRAMIDE_LOADER = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json().then(function(j){return{datos:j,estado:r.headers.get('x-ipc-estado')}})})}";
