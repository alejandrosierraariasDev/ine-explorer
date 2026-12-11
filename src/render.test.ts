import { expect, it } from 'vitest';
import { escapeHtml, renderPage } from './render.js';

it('escapes', () => {
  expect(escapeHtml('<a href="x">&</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
});
it('renders headline and phrase', () => {
  const html = renderPage('frase');
  expect(html).toContain('<h1>IPC frente a salarios</h1>');
  expect(html).toContain('<p>frase</p>');
});
