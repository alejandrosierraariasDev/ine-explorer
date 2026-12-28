import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { conRutaDemo, DEMO_REDIRECCION } from './graficos-demo.js';

interface Lugar {
  pathname: string;
  search: string;
  hash: string;
  replace: (url: string) => void;
}

/** Ejecuta el script de la vuelta con una `location` de prueba y devuelve a dónde lleva (o `null` si no lleva). */
function destino(pathname: string, search = '', hash = ''): string | null {
  let ido: string | null = null;
  const lugar: Lugar = { pathname, search, hash, replace: (url) => { ido = url; } };
  const codigo = DEMO_REDIRECCION.replace(/^<script>/, '').replace(/<\/script>$/, '');
  // El script usa `location` libre: se ejecuta en un DOM real con una `location` de prueba en su lugar.
  const w = new JSDOM('', { runScripts: 'outside-only' }).window as unknown as { lugar: Lugar; eval(s: string): void };
  w.lugar = lugar;
  w.eval(`(function(location){${codigo}})(lugar)`);
  return ido;
}

describe('vuelta al gráfico de ejemplo desde la portada estática', () => {
  it('lleva graficos/demo, con o sin barra final, a graficos/demo.html en la misma ruta base', () => {
    expect(destino('/graficos/demo')).toBe('/graficos/demo.html');
    expect(destino('/graficos/demo/')).toBe('/graficos/demo.html');
    expect(destino('/base/sub/graficos/demo')).toBe('/base/sub/graficos/demo.html');
  });
  it('conserva la consulta y el fragmento', () => {
    expect(destino('/graficos/demo', '?a=1', '#x')).toBe('/graficos/demo.html?a=1#x');
  });
  it('no mueve las demás rutas', () => {
    for (const ruta of ['/', '/index.html', '/graficos/demo.html', '/graficos/demos', '/graficos/demo/otra', '/xgraficos/demo/a']) expect(destino(ruta)).toBeNull();
  });
});

describe('conRutaDemo', () => {
  it('pone la vuelta al principio del <head> y deja lo demás igual', () => {
    expect(conRutaDemo('<html><head><title>t</title></head><body>$&</body></html>')).toBe(`<html><head>${DEMO_REDIRECCION}<title>t</title></head><body>$&</body></html>`);
  });
  it('falla si la página no tiene exactamente un <head>', () => {
    expect(() => conRutaDemo('<html><body></body></html>')).toThrow('la página no tiene un <head>');
    expect(() => conRutaDemo('<head></head><head></head>')).toThrow('la página no tiene un <head>');
  });
});
