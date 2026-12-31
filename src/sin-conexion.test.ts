import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { REGISTRO_SNIPPET, RESPALDO_SNIPPET, SIN_CONEXION_PATH, SIN_CONEXION_SCRIPT, SIN_CONEXION_TAG } from './offline.js';
import { EXPLORE_TAG, offlineTag, renderPage } from './render.js';
import { createApp, htmlOf } from './server.js';

/**
 * FACT-97: la portada registra el worker y guarda sus datos también cuando no lleva el gráfico (ni, por tanto,
 * explore.js): INE lento o caído, aviso de datos. Con gráfico, explore.js ya lo hace y el documento no cambia.
 */
const CHART = '<svg></svg><script>1</script>';

describe('script del uso sin conexión de la portada', () => {
  it('es el respaldo de datos seguido del registro del worker, publicado en /sin-conexion.js', () => {
    expect(SIN_CONEXION_PATH).toBe('/sin-conexion.js');
    expect(SIN_CONEXION_SCRIPT).toBe(`${RESPALDO_SNIPPET}\n${REGISTRO_SNIPPET}`);
    expect(SIN_CONEXION_TAG).toBe('<script src="sin-conexion.js"></script>');
  });

  it('la cabecera de la portada sin gráfico lo pide antes que nada; con gráfico no (lo trae explore.js)', () => {
    expect(offlineTag('')).toBe(SIN_CONEXION_TAG);
    expect(offlineTag('<svg></svg>')).toBe(SIN_CONEXION_TAG);
    expect(offlineTag(CHART)).toBe('');
    const sin = renderPage('frase');
    expect(sin).toContain(`<head>${SIN_CONEXION_TAG}<meta charset="utf-8">`);
    expect(sin.split(SIN_CONEXION_TAG)).toHaveLength(2);
    const con = renderPage('frase', CHART);
    expect(con).toContain('<head><meta charset="utf-8">');
    expect(con).not.toContain(SIN_CONEXION_TAG);
    expect(con).toContain(EXPLORE_TAG);
  });

  it('la portada servida con el aviso y sin gráfico también lo lleva, una vez', () => {
    const html = htmlOf({ phrase: 'frase', chart: '', notice: '<p class="notice">aviso</p>' }).toString('utf8');
    expect(html.split(SIN_CONEXION_TAG)).toHaveLength(2);
    expect(html.indexOf(SIN_CONEXION_TAG)).toBeLessThan(html.indexOf('</head>'));
  });

  it('la app sirve /sin-conexion.js como JavaScript, con el script exacto', async () => {
    const app = createApp({ url: 'u', fetcher: () => Promise.reject(new Error('sin INE')) });
    await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
    try {
      const r = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${SIN_CONEXION_PATH}`);
      expect([r.status, r.headers.get('content-type'), await r.text()]).toEqual([200, 'text/javascript; charset=utf-8', SIN_CONEXION_SCRIPT]);
    } finally {
      app.close();
    }
  });
});
