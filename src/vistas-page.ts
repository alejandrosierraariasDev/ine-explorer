/**
 * Una página propia por vista (FACT-94): IPC, dispersión renta-paro, cuadrícula de calor del paro, áreas apiladas por
 * sector y pirámide de población (el Explorador ya tiene la suya). Cada página lleva su cabecera, la navegación entre
 * vistas, un <main> con el hueco de su vista y solo el script (o los scripts) de esa vista: así cada filtro (`filtro-*`),
 * el elemento principal (`vista-principal`) y su mensaje de error aparecen una sola vez en el documento, y la dirección
 * de la página guarda solo los filtros de esa vista.
 *
 * Los scripts son los mismos de la portada y de «Relaciones» (mismas rutas relativas): cada uno pone su vista en su hueco.
 * La portada y «Relaciones» no cambian.
 */
import { DISPERSION_FILTROS_PATH } from './dispersion-filtros.js';
import { DISPERSION_SCRIPT_PATH } from './dispersion-view.js';
import { HEAT_PORTADA_PATH } from './heatmap-portada-page.js';
import { IPC_FILTROS_PATH } from './ipc-filtros-page.js';
import { PORTADA_IPC_PATH } from './ipc-portada-page.js';
import { AREAS_PATH, AREAS_STYLE } from './ocupados-page.js';
import { PIRAMIDE_HUECO, PIRAMIDE_SCRIPT_PATH } from './piramide-page.js';
import { DISPERSION_VISTA, RELACIONES_STYLE } from './relaciones-page.js';
import { FAVICON_PATH, FICHA_STYLE, FOOTER, PAGE_STYLE, TYPE_STYLE } from './render.js';
import { HISTORIAL_SNIPPET } from './historial.js';
import { VISTAS_NAV_STYLE, navVistas } from './vistas-nav.js';
import { LANG_PATH } from './i18n.js';
import { SIN_CONEXION_TAG } from './offline.js';

/** Lo que distingue la página de una vista. */
export interface VistaPagina {
  /** Ruta de la página (relativa a la raíz, con «/» inicial). */
  readonly path: string;
  /** Título del documento y de su <h1>. */
  readonly titulo: string;
  /** Entradilla bajo el título y descripción del documento. */
  readonly lede: string;
  /** Marcado fijo de la vista dentro de <main> (el hueco donde la pone su script). */
  readonly cuerpo: string;
  /** Rutas de sus scripts (con «/» inicial). */
  readonly scripts: readonly string[];
}

/** Hoja de las páginas de vista, detrás de las comunes: el hueco de la lista del periodo de las áreas. */
export const VISTA_STYLE = '<style>.vista-filtros{display:flex;flex-wrap:wrap;gap:var(--space-4);min-width:0}.vista-filtros:empty{display:none}.oc-hueco[data-testid="vista-principal"]{display:grid;gap:var(--space-4);min-width:0}</style>';

/** Sección de la vista con el marco de «Relaciones» de la portada: su tarjeta, su título y el contenido dado. */
function seccion(id: string, titulo: string, contenido: string): string {
  return `<section class="oc-section" id="${id}" aria-labelledby="${id}-titulo"><div class="oc-card"><h2 id="${id}-titulo">${titulo}</h2>${contenido}</div></section>`;
}

/** Las cinco vistas con página propia. */
export const VISTAS_PAGINAS: readonly VistaPagina[] = [
  {
    path: '/ipc.html',
    titulo: 'IPC general de España',
    lede: 'Variación anual del IPC general, mes a mes, por territorio y periodo.',
    cuerpo: '',
    scripts: [PORTADA_IPC_PATH, IPC_FILTROS_PATH],
  },
  {
    path: '/dispersion.html',
    titulo: 'Renta y paro por comunidad autónoma',
    lede: 'Renta neta media por persona frente a la tasa de paro, un punto por territorio.',
    cuerpo: `<section class="rel-card" aria-label="Renta y paro por comunidad autónoma"><div class="rel-card">${DISPERSION_VISTA}</div></section>`,
    scripts: [DISPERSION_SCRIPT_PATH, DISPERSION_FILTROS_PATH],
  },
  {
    path: '/calor.html',
    titulo: 'Tasa de paro por comunidad y trimestre',
    lede: 'Cuadrícula de calor de la tasa de paro de cada comunidad autónoma, trimestre a trimestre.',
    cuerpo: seccion('vista-calor', 'Cuadrícula de calor del paro', '<div class="oc-hueco" id="relaciones-calor"></div>'),
    scripts: [HEAT_PORTADA_PATH],
  },
  {
    path: '/areas.html',
    titulo: 'Empleo por sector económico',
    lede: 'Ocupados por sector (agricultura, industria, construcción y servicios), trimestre a trimestre.',
    cuerpo: seccion('vista-areas', 'Áreas apiladas por sector', '<div class="vista-filtros" id="areas-periodo"></div><div class="oc-hueco" id="relaciones-ocupados"></div>'),
    scripts: [AREAS_PATH],
  },
  {
    path: '/piramide.html',
    titulo: 'Pirámide de población',
    lede: 'Población por sexo y edad, de un territorio, entre dos años.',
    cuerpo: seccion('relaciones', 'Relaciones', PIRAMIDE_HUECO),
    scripts: [PIRAMIDE_SCRIPT_PATH],
  },
];

/** Documento de la página de una vista (con atrás y adelante, FACT-93: el fragmento del historial). Todas las rutas son relativas: vale servida por la app y publicada bajo un subdirectorio. */
export function vistaDoc(v: VistaPagina): string {
  const archivo = v.path.slice(1);
  const head =
    `<head>${SIN_CONEXION_TAG}<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="description" content="${v.lede}"><meta name="theme-color" content="#121416"><link rel="icon" type="image/svg+xml" href="${FAVICON_PATH.slice(1)}">` +
    `${TYPE_STYLE}<title>${v.titulo} · ine-explorer</title>${PAGE_STYLE}${FICHA_STYLE}${RELACIONES_STYLE}${AREAS_STYLE}${VISTAS_NAV_STYLE}${VISTA_STYLE}</head>`;
  const header = '<header class="site-header"><a class="brand" href="./">ine-explorer</a><nav aria-label="Páginas"><a href="./">Portada</a><a href="relaciones.html">Relaciones</a><a href="explorador.html">Explorador</a></nav></header>';
  // FACT-100: cada vista carga también el selector de idioma (lang.js lo pone en su cabecera común).
  const scripts = [...v.scripts, LANG_PATH].map((s) => `<script src="${s.slice(1)}" defer></script>`).join('') + `<script>${HISTORIAL_SNIPPET}</script>`;
  return `<!doctype html>
<html lang="es">
${head}
<body>${header}<main>${navVistas(archivo)}<section class="headline"><h1>${v.titulo}</h1><p class="lede">${v.lede}</p></section>${v.cuerpo}</main>${FOOTER}${scripts}</body>
</html>
`;
}

/** Las páginas de las vistas: ruta y documento de cada una. */
export const VISTAS_DOCS: ReadonlyArray<readonly [string, string]> = VISTAS_PAGINAS.map((v) => [v.path, vistaDoc(v)] as const);
