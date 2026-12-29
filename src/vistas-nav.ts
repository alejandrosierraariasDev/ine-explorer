/**
 * Navegación entre las vistas (FACT-94): cada vista que guarda sus filtros en la dirección tiene su propia página, y todas
 * llevan los mismos seis enlaces, sin filtros en la dirección (así cada vista se abre con sus valores por defecto). Las
 * rutas son relativas, sin «/» inicial: la web se publica bajo una ruta base.
 */

/** Las seis vistas: marca de prueba de su enlace, su página y su nombre. */
export const VISTAS: ReadonlyArray<readonly [string, string, string]> = [
  ['nav-ipc', 'ipc.html', 'IPC'],
  ['nav-dispersion', 'dispersion.html', 'Renta y paro'],
  ['nav-calor', 'calor.html', 'Paro por trimestre'],
  ['nav-areas', 'areas.html', 'Empleo por sector'],
  ['nav-piramide', 'piramide.html', 'Pirámide de población'],
  ['nav-explorador', 'explorador.html', 'Explorador'],
];

/** Hoja de la navegación: solo tokens de la página; los enlaces se reparten en filas y nunca desbordan. */
export const VISTAS_NAV_STYLE =
  '<style>.vistas-nav{display:flex;flex-wrap:wrap;gap:var(--space-2) var(--space-4);margin-block:var(--space-0) var(--space-4);padding-block:var(--space-2)}' +
  '.vistas-nav a{min-width:0}.vistas-nav a[aria-current="page"]{color:var(--color-text);font-weight:700;text-decoration-thickness:2px}</style>';

/** Los seis enlaces; el de la página `actual` va marcado como la página en la que se está. */
export function navVistas(actual: string): string {
  const enlaces = VISTAS.map(([testid, href, nombre]) => `<a href="${href}" data-testid="${testid}"${href === actual ? ' aria-current="page"' : ''}>${nombre}</a>`).join('');
  return `<nav class="vistas-nav" aria-label="Vistas">${enlaces}</nav>`;
}
