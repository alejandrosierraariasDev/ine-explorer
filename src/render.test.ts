import { expect, it } from 'vitest';
import { escapeHtml, FOOTER, renderPage } from './render.js';

it('escapes', () => {
  expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});
it('renders headline and phrase', () => {
  const html = renderPage('frase');
  expect(html).toContain('<h1>IPC frente a salarios</h1>');
  expect(html).toContain('<p>frase</p>');
});
for (const chart of ['', '<svg></svg>']) {
  it(`renders footer links after main (chart=${chart})`, () => {
    expect(FOOTER).toBe(
      '<footer><p>Fuente: <a href="https://www.ine.es/">Instituto Nacional de Estadística (INE)</a>. <a href="https://www.ine.es/dyngs/INEbase/listaoperaciones.htm">Operaciones estadísticas del INE</a></p></footer>',
    );
    const html = renderPage('frase', chart);
    expect(html).toContain(`${chart}</main>${FOOTER}</body>`);
  });
}
