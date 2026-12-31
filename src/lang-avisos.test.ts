import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const script = readFileSync('public/lang.js', 'utf8');

function pagina(avisos: string[]): Document {
  const parrafos = avisos.map((a) => '<p>' + a + '</p>').join('');
  const html = `<html lang="es"><body><header class="site-header"></header><main><h1>Portada</h1>${parrafos}</main></body></html>`;
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'http://localhost/?lang=en' });
  dom.window.eval(script);
  return dom.window.document;
}

describe('avisos de datos en inglés (FACT-106)', () => {
  it('traduce sin conexión, dato nuevo y dato revisado', () => {
    const d = pagina([
      'Sin conexión: mostrando datos guardados del 29/12/2026.',
      'Dato nuevo: octubre de 2026',
      'Dato revisado: agosto de 2026, antes 2,1 %, ahora 2,3 %',
      'Mostrando el último dato disponible del 15/11/2026: no se pudo actualizar desde el INE',
    ]);
    const t = Array.from(d.querySelectorAll('main p')).map((p) => p.textContent);
    expect(t).toEqual([
      'No connection: showing data saved on 29/12/2026.',
      'New data: October 2026',
      'Revised data: August 2026, previously 2,1 %, now 2,3 %',
      'Showing the latest available data from 15/11/2026: it could not be updated from the INE',
    ]);
  });
  it('un mes desconocido no se traduce', () => {
    const d = pagina(['Dato nuevo: foo de 2026', 'Dato revisado: foo de 2026, antes 1 %, ahora 2 %']);
    expect(d.querySelectorAll('main p')[0]?.textContent).toBe('Dato nuevo: foo de 2026');
    expect(d.querySelectorAll('main p')[1]?.textContent).toBe('Dato revisado: foo de 2026, antes 1 %, ahora 2 %');
  });
});
