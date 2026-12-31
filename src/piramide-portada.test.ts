import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { conPiramide, PIRAMIDE_SCRIPT_PATH, PIRAMIDE_TAG } from './piramide-page.js';
import { EXPLORE_TAG } from './render.js';
import { htmlOf } from './server.js';

/** Etiquetas <script src> de un documento, en orden. */
const scripts = (html: string): string[] => Array.from(html.matchAll(/<script src="([^"]+)"/g), (m) => String(m[1]));

describe('pirámide en la portada', () => {
  it('sin el script de exploración se añade la etiqueta de la pirámide justo antes de </body>', () => {
    expect(PIRAMIDE_TAG).toBe('<script src="relaciones-piramide.js" defer></script>');
    expect(conPiramide('<body><main>x</main>$&</body>\n</html>')).toBe(`<body><main>x</main>$&${PIRAMIDE_TAG}</body>\n</html>`);
  });

  it('con el script de exploración (que ya la carga) la portada no cambia', () => {
    const html = `<body>${EXPLORE_TAG}</body>`;
    expect(conPiramide(html)).toBe(html);
    expect(readFileSync(new URL('../public/explore.js', import.meta.url), 'utf8')).toContain(`s.src = '${PIRAMIDE_SCRIPT_PATH.slice(1)}'`);
  });

  it('la portada servida sin datos de salarios (sin gráfico ni script de exploración) carga la pirámide una sola vez', () => {
    const html = htmlOf({ phrase: 'frase', chart: '', notice: '' }).toString('utf8');
    expect(html).not.toContain(EXPLORE_TAG);
    expect(scripts(html).filter((s) => s === 'relaciones-piramide.js')).toHaveLength(1);
    expect(scripts(html)).toEqual(['sin-conexion.js', 'relaciones-areas.js', 'relaciones-piramide.js', 'heatmap-portada.js', 'ipc-portada.js']);
  });

  it('la portada servida con el gráfico (script de exploración) no repite la etiqueta de la pirámide', () => {
    const html = htmlOf({ phrase: 'frase', chart: '<svg></svg><script>1</script>', notice: '' }).toString('utf8');
    expect(html).toContain(EXPLORE_TAG);
    expect(scripts(html)).not.toContain('relaciones-piramide.js');
  });
});
