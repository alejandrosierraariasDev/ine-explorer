import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PRESUPUESTO_BYTES,
  bytesGzip,
  carpetaBase,
  evaluarPeso,
  formatoKb,
  medirCarga,
  pasoDePeso,
  recursosIniciales,
  resolver,
  rutaLocal,
} from './peso-carga.js';

describe('recursosIniciales', () => {
  it('separa externos y en línea, y descarta lo que no es JS ni CSS', () => {
    const html = `<link rel="icon" href="f.svg"><link rel="stylesheet" href='a.css'><link href=x.css rel=stylesheet>
<style>b{}</style><style> </style><script>var a=1</script><script src="e.js" defer></script>
<script type="application/json">{"a":1}</script><script type="module">let b</script><script src=m.js type="text/javascript"></script>
<script type="text/plain" src="p.js"></script><link href="sin-rel.css"><link><LINK REL="Stylesheet"><img src="i.png">`;
    expect(recursosIniciales(html)).toEqual({
      externos: ['a.css', 'x.css', 'e.js', 'm.js'],
      enLinea: ['b{}', 'var a=1', 'let b'],
    });
  });
  it('un documento sin recursos no tiene nada', () => {
    expect(recursosIniciales('<p>hola</p>')).toEqual({ externos: [], enLinea: [] });
  });
  it('limpia consultas y anclas y descarta los remotos y data:', () => {
    const html = `<script src="./app.js?v=1"></script><link rel="stylesheet" href="/s.css#x">
<script src="https://cdn.example/x.js"></script><script src="//cdn.example/y.js"></script>
<link rel="stylesheet" href="data:text/css,b{}"><script src="?v=2"></script>`;
    expect(recursosIniciales(html)).toEqual({ externos: ['app.js', 's.css'], enLinea: [] });
  });
  it('resuelve las relativas frente a <base href>', () => {
    const html = `<base href="/sub/"><script src="a.js"></script><script src="/b.js"></script>`;
    expect(recursosIniciales(html).externos).toEqual(['sub/a.js', 'b.js']);
  });
  it('con una base remota solo cuentan las absolutas', () => {
    const html = `<base href="https://x.example/"><script src="a.js"></script><script src="/b.js"></script>`;
    expect(recursosIniciales(html).externos).toEqual(['b.js']);
  });
});

describe('recursosIniciales: tipos y mayúsculas', () => {
  it('reconoce los tipos de JS y rel stylesheet exactos, sin importar mayúsculas', () => {
    const html = `<script type="text/ecmascript">a</script><script type="application/javascript">b</script>
<script type="MODULE">c</script><script type="xmodule">d</script><script type="modulex">e</script>
<link rel="alternate stylesheet" href="alt.css"><link rel="xstylesheet" href="x.css"><link rel="stylesheetx" href="y.css">
<LINK REL="STYLESHEET" HREF="u.css"><link rel="stylesheet" type="text/css" href="t.css"><SCRIPT SRC="S.js"></SCRIPT>
<style src="z.css">s{}</style>`;
    expect(recursosIniciales(html)).toEqual({ externos: ['alt.css', 'u.css', 't.css', 'S.js'], enLinea: ['a', 'b', 'c', 's{}'] });
  });
});

describe('rutaLocal', () => {
  it('quita consulta, ancla, ./ y /', () => {
    expect(rutaLocal('a.js?v=1')).toBe('a.js');
    expect(rutaLocal('a.css#x?y')).toBe('a.css');
    expect(rutaLocal('./d/a.js')).toBe('d/a.js');
    expect(rutaLocal('/d/a.js')).toBe('d/a.js');
    expect(rutaLocal(' a.js ')).toBe('a.js');
    expect(rutaLocal('.//a.js')).toBe('a.js');
    expect(rutaLocal('x?a\nb')).toBe('x');
    expect(rutaLocal('x#?a')).toBe('x');
  });
  it('las remotas y las vacías no son locales', () => {
    expect(rutaLocal('wss://x/a.js')).toBeUndefined();
    expect(rutaLocal('HTTPS://x/a.js')).toBeUndefined();
    expect(rutaLocal('//x/a.js')).toBeUndefined();
    expect(rutaLocal('data:text/javascript,1')).toBeUndefined();
    expect(rutaLocal('blob+x.y-z:1')).toBeUndefined();
    expect(rutaLocal('?v=1')).toBeUndefined();
    expect(rutaLocal('/')).toBeUndefined();
  });
  it('un nombre con dos puntos que no empieza por esquema es local', () => {
    expect(rutaLocal('1a:b.js')).toBe('1a:b.js');
    expect(rutaLocal('d/a:b.js')).toBe('d/a:b.js');
  });
});

describe('carpetaBase y resolver', () => {
  it('carpeta de <base href>', () => {
    expect(carpetaBase('<p>')).toBe('');
    expect(carpetaBase('<base target="_blank">')).toBe('');
    expect(carpetaBase('<base href="/">')).toBe('');
    expect(carpetaBase('<base href="/sub/">')).toBe('sub/');
    expect(carpetaBase('<base href="pag.html">')).toBe('');
    expect(carpetaBase('<base href="a/b/c">')).toBe('a/b/');
    expect(carpetaBase('<base href="sub/pag.html?x">')).toBe('sub/');
    expect(carpetaBase('<BASE HREF="https://x/sub/">')).toBeUndefined();
    expect(carpetaBase('<base href=" https://x/">')).toBeUndefined();
    expect(carpetaBase('<base href="?x">')).toBe('');
  });
  it('resolver respeta las absolutas y la base', () => {
    expect(resolver('a.js', 'sub/')).toBe('sub/a.js');
    expect(resolver(' /a.js', 'sub/')).toBe('a.js');
    expect(resolver('a.js', undefined)).toBeUndefined();
    expect(resolver('/a.js', undefined)).toBe('a.js');
    expect(resolver('HTTPS://x/a.js', 'sub/')).toBeUndefined();
  });
});

describe('evaluarPeso', () => {
  it('formatea KB con una decimal', () => {
    expect(formatoKb(153600)).toBe('150.0 KB');
    expect(evaluarPeso(153600).linea).toBe('Peso comprimido de JS+CSS de la carga inicial de la portada: 150.0 KB');
  });
  it('200.0 KB exactos cumplen', () => {
    const v = evaluarPeso(204800);
    expect(v).toEqual({
      bytes: 204800,
      ok: true,
      linea: 'Peso comprimido de JS+CSS de la carga inicial de la portada: 200.0 KB',
      mensaje: 'Dentro del presupuesto de peso de 200 KB',
    });
  });
  it('200.1 KB falla', () => {
    const v = evaluarPeso(204900);
    expect(v.ok).toBe(false);
    expect(v.mensaje).toBe('Se superó el presupuesto de peso de 200 KB: 200.1 KB medidos, 0.1 KB de exceso');
  });
  it('450 KB: dice presupuesto de peso, 200 KB y 250.0 KB de exceso', () => {
    const v = evaluarPeso(450 * 1024);
    expect(v.ok).toBe(false);
    expect(v.mensaje).toBe('Se superó el presupuesto de peso de 200 KB: 450.0 KB medidos, 250.0 KB de exceso');
    expect(PRESUPUESTO_BYTES).toBe(204800);
  });
});

/** Bytes poco compresibles y reproducibles (generador congruencial con semilla fija). */
function ruido(n: number, semilla: number): Buffer {
  const b = Buffer.alloc(n);
  let x = semilla;
  for (let i = 0; i < n; i++) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    b[i] = x >>> 24;
  }
  return b;
}

const carpetas: string[] = [];
function dist(ficheros: Record<string, string | Buffer>): string {
  const d = mkdtempSync(join(tmpdir(), 'peso-'));
  carpetas.push(d);
  for (const [ruta, contenido] of Object.entries(ficheros)) {
    mkdirSync(join(d, ruta, '..'), { recursive: true });
    writeFileSync(join(d, ruta), contenido);
  }
  return d;
}
function capturar(): { log: string[]; error: string[]; salida: { log: (t: string) => void; error: (t: string) => void } } {
  const log: string[] = [];
  const error: string[] = [];
  return { log, error, salida: { log: (t) => log.push(t), error: (t) => error.push(t) } };
}
afterEach(() => {
  for (const d of carpetas.splice(0)) rmSync(d, { recursive: true, force: true });
});

const PORTADA = `<link rel="stylesheet" href="c.css"><script src="a.js"></script><script src="./b.js?v=1"></script>
<script>var x=1</script><img src="i.png"><script src="https://cdn.example/r.js"></script>`;
const base = { 'index.html': PORTADA, 'a.js': ruido(3000, 1), 'b.js': ruido(2000, 2), 'c.css': ruido(1000, 3) };
const esperado = bytesGzip(ruido(3000, 1)) + bytesGzip(ruido(2000, 2)) + bytesGzip(ruido(1000, 3)) + bytesGzip('var x=1');

describe('medirCarga', () => {
  it('suma el gzip de JS y CSS de la carga inicial, sin imágenes ni lo que no carga', () => {
    const d = dist({ ...base, 'i.png': ruido(100 * 1024, 4), 'suelto.js': ruido(100 * 1024, 5) });
    expect(medirCarga(d)).toBe(esperado);
  });
  it('gzip de bytes poco compresibles ocupa casi lo mismo', () => {
    const n = bytesGzip(ruido(1024, 9));
    expect(n).toBeGreaterThan(1024);
    expect(n).toBeLessThan(1100);
    expect(bytesGzip('a'.repeat(1000))).toBeLessThan(40);
    expect(bytesGzip(Buffer.from(''))).toBe(20);
  });
});

describe('pasoDePeso', () => {
  it('dentro del presupuesto: escribe la cifra y sale con 0', () => {
    const c = capturar();
    expect(pasoDePeso(dist(base), c.salida)).toBe(0);
    expect(c.log).toEqual([evaluarPeso(esperado).linea, 'Dentro del presupuesto de peso de 200 KB']);
    expect(c.error).toEqual([]);
  });
  it('300 KB poco compresibles más: falla con el exceso', () => {
    const c = capturar();
    const d = dist({ ...base, 'index.html': `${PORTADA}<script src="grande.js"></script>`, 'grande.js': ruido(300 * 1024, 7) });
    const bytes = esperado + bytesGzip(ruido(300 * 1024, 7));
    expect(pasoDePeso(d, c.salida)).toBe(1);
    expect(c.log).toEqual([evaluarPeso(bytes).linea]);
    expect(c.error).toEqual([evaluarPeso(bytes).mensaje]);
    expect(c.error[0]).toContain('presupuesto de peso de 200 KB');
  });
  it('si falta un recurso local, lo dice sin lanzar y sale con 1', () => {
    const c = capturar();
    const d = dist({ 'index.html': '<script src="no.js"></script>' });
    expect(pasoDePeso(d, c.salida)).toBe(1);
    expect(c.log).toEqual([]);
    expect(c.error).toEqual([`No se pudo medir el peso de la portada: falta ${join(d, 'no.js')}`]);
  });
  it('si falta index.html, lo dice', () => {
    const c = capturar();
    const d = dist({});
    expect(pasoDePeso(d, c.salida)).toBe(1);
    expect(c.error).toEqual([`No se pudo medir el peso de la portada: falta ${join(d, 'index.html')}`]);
  });
});
