import { describe, expect, it } from 'vitest';
import { TERRITORIOS } from './ocupados.js';
import { PIRAMIDE_LOADER } from './piramide-view.js';
import { PIRAMIDE_HUECO, PIRAMIDE_SCRIPT, PIRAMIDE_SCRIPT_PATH, PIRAMIDE_STYLE, PIRAMIDE_TAG } from './piramide-page.js';

// Cada regla de la hoja de la pirámide se comprueba por separado: si falta un tramo, la pirámide pierde su forma.
const REGLAS = [
  '<style>:root{--pir-etiqueta:3.25rem;--pir-fila:1.5rem;--pir-font:var(--font-size-base);--pir-contorno:2px;--pir-barra:var(--color-accent);--pir-anim:300ms}',
  '.pir{display:grid;gap:var(--space-0);min-width:0;font-size:var(--pir-font);font-variant-numeric:tabular-nums}',
  '.pir-lados,.pir-fila{display:grid;grid-template-columns:minmax(0,1fr) var(--pir-etiqueta) minmax(0,1fr);align-items:stretch;min-width:0}',
  '.pir-lados .pir-izq{text-align:right;padding-right:var(--space-2)}.pir-lados .pir-der{text-align:left;padding-left:var(--space-2)}',
  '.pir-fila{height:var(--pir-fila)}.pir-lado{position:relative;min-width:0}',
  '.pir-edad{display:flex;align-items:center;justify-content:center;color:var(--color-text-muted);white-space:nowrap}',
  '.pir-barra,.pir-contorno{position:absolute;top:2px;bottom:2px;box-sizing:border-box;display:block}',
  '.pir-barra{background:var(--pir-barra)}.pir-contorno{z-index:1;background:transparent;border:var(--pir-contorno) solid var(--color-text)}',
  '.pir-izq .pir-barra,.pir-izq .pir-contorno{right:0}.pir-der .pir-barra,.pir-der .pir-contorno{left:0}',
  '.pir-leyenda{display:flex;flex-wrap:wrap;gap:var(--space-2) var(--space-4);justify-content:center;list-style:none;',
  '.pir-entrada{display:flex;align-items:center;gap:var(--space-2)}',
  '.pir-marca-barra{background:var(--pir-barra)}.pir-marca-contorno{background:transparent;',
  '.pir-fuente{margin:var(--space-0);color:var(--color-text-muted);font-size:var(--pir-font)}.pir-bloque{min-width:0}.pir-conclusion{margin:var(--space-4) var(--space-0);max-width:65ch;font-weight:700;color:var(--color-text)}.pir-tabla-caja{margin-top:var(--space-4);max-width:100%;overflow-x:auto}.pir-tabla{width:100%;border-collapse:collapse;font-size:var(--pir-font);font-variant-numeric:tabular-nums}.pir-tabla caption{text-align:left;color:var(--color-text-muted);padding-bottom:var(--space-2)}.pir-tabla th,.pir-tabla td{padding:var(--space-1) var(--space-2);border-bottom:1px solid var(--color-border);text-align:right}.pir-tabla th:first-child{text-align:left}.pir-tabla thead th{font-weight:700;vertical-align:bottom}.pir-aviso{max-width:65ch}',
];

describe('hoja de la pirámide', () => {
  it.each(REGLAS)('contiene %s', (regla) => {
    expect(PIRAMIDE_STYLE).toContain(regla);
  });
  it('empieza por la etiqueta de estilo, termina con ella y no tiene reglas vacías', () => {
    expect(PIRAMIDE_STYLE.startsWith('<style>:root{')).toBe(true);
    expect(PIRAMIDE_STYLE.endsWith('}</style>')).toBe(true);
    expect(PIRAMIDE_STYLE).not.toContain('{}');
    expect(PIRAMIDE_STYLE.match(/<style>/g)).toHaveLength(1);
  });
  it('la cabecera de lados va en negrita y separada de las filas', () => {
    expect(PIRAMIDE_STYLE).toContain('.pir-lados{font-weight:700;color:var(--color-text);padding-bottom:var(--space-2)}');
  });
  it('las marcas de la leyenda tienen tamaño fijo y el pie de la leyenda su relleno', () => {
    expect(PIRAMIDE_STYLE).toContain('.pir-marca{display:inline-block;box-sizing:border-box;width:var(--space-4);height:var(--space-3);flex:none}');
    expect(PIRAMIDE_STYLE).toContain('margin:var(--space-0);padding:var(--space-4) var(--space-0) var(--space-0);font-size:var(--pir-font);color:var(--color-text)}');
    expect(PIRAMIDE_STYLE).toContain('.pir-marca-contorno{background:transparent;border:var(--pir-contorno) solid var(--color-text)}');
  });
});

describe('piezas de la página de la pirámide', () => {
  it('hueco, ruta y etiqueta del script', () => {
    expect(PIRAMIDE_HUECO).toBe(
      '<div class="oc-hueco" id="relaciones-piramide"><div class="pir-cargando" data-testid="piramide-cargando" role="status"><h3>Población por sexo y edad</h3><p class="pir-cargando-texto">Cargando los datos de población…</p></div></div>',
    );
    expect(PIRAMIDE_SCRIPT_PATH).toBe('/relaciones-piramide.js');
    expect(PIRAMIDE_TAG).toBe('<script src="relaciones-piramide.js" defer></script>');
  });
  it('el script arranca la pirámide con su hoja y la ruta relativa de sus datos', () => {
    const boot = `montarPiramide(document,${JSON.stringify({ estilo: PIRAMIDE_STYLE, url: 'data/piramide/espana.json', territorios: TERRITORIOS })},${PIRAMIDE_LOADER},window);`;
    expect(PIRAMIDE_SCRIPT).toContain(boot);
  });
});
