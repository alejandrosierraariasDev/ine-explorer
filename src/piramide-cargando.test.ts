import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { PIRAMIDE_CARGANDO, PIRAMIDE_CARGANDO_STYLE, PIRAMIDE_HUECO } from './piramide-page.js';
import { RELACIONES_HTML, RELACIONES_STYLE } from './relaciones-page.js';

describe('estado de carga de la pirámide', () => {
  it('título del bloque y texto de carga, como estado', () => {
    expect(PIRAMIDE_CARGANDO).toBe(
      '<div class="pir-cargando" data-testid="piramide-cargando" role="status"><h3>Población por sexo y edad</h3><p class="pir-cargando-texto">Cargando los datos de población…</p></div>',
    );
    expect(PIRAMIDE_HUECO).toBe(`<div class="oc-hueco" id="relaciones-piramide">${PIRAMIDE_CARGANDO}</div>`);
  });
  it('se oculta en cuanto el hueco tiene el bloque o el aviso, y solo usa tokens', () => {
    expect(PIRAMIDE_CARGANDO_STYLE).toBe(
      '.pir-cargando{min-width:0;padding-block:var(--space-4)}.pir-cargando-texto{margin:var(--space-0);color:var(--color-text-muted)}' +
        '#relaciones-piramide:has([data-testid="piramide-bloque"])>.pir-cargando{display:none}' +
        '#relaciones-piramide:has([data-testid="data-warning"])>.pir-cargando{display:none}',
    );
    expect(RELACIONES_STYLE).toContain(PIRAMIDE_CARGANDO_STYLE);
  });
  it('la página «Relaciones» lo muestra antes de que llegue el script', () => {
    const d = new JSDOM(RELACIONES_HTML).window.document;
    const carga = d.querySelectorAll('#relaciones-piramide > [data-testid="piramide-cargando"]');
    expect(carga).toHaveLength(1);
    expect(carga[0]?.textContent).toBe('Población por sexo y edadCargando los datos de población…');
  });
});
