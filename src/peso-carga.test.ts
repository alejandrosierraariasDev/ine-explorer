import { describe, expect, it } from 'vitest';
import { PRESUPUESTO_BYTES, evaluarPeso, formatoKb, recursosIniciales } from './peso-carga.js';

describe('recursosIniciales', () => {
  it('separa externos y en línea, y descarta lo que no es JS ni CSS', () => {
    const html = `<link rel="icon" href="f.svg"><link rel="stylesheet" href='a.css'><link href=x.css rel=stylesheet>
<style>b{}</style><style> </style><script>var a=1</script><script src="e.js" defer></script>
<script type="application/json">{"a":1}</script><script type="module">let b</script><script src=m.js type="text/javascript"></script>
<LINK REL="Stylesheet">`;
    expect(recursosIniciales(html)).toEqual({
      externos: ['a.css', 'x.css', 'e.js', 'm.js'],
      enLinea: ['b{}', 'var a=1', 'let b'],
    });
  });
  it('un documento sin recursos no tiene nada', () => {
    expect(recursosIniciales('<p>hola</p>')).toEqual({ externos: [], enLinea: [] });
  });
});

describe('evaluarPeso', () => {
  it('formatea KB con una decimal', () => {
    expect(formatoKb(153600)).toBe('150.0 KB');
    expect(evaluarPeso(153600).linea).toContain('150.0 KB');
  });
  it('200.0 KB exactos cumplen', () => {
    const v = evaluarPeso(204800);
    expect(v.ok).toBe(true);
    expect(v.mensaje).toContain('200 KB');
  });
  it('200.1 KB falla', () => {
    const v = evaluarPeso(204900);
    expect(v.ok).toBe(false);
    expect(v.mensaje).toContain('200.1 KB');
    expect(v.mensaje).toContain('0.1 KB de exceso');
  });
  it('450 KB: dice presupuesto de peso, 200 KB y 250.0 KB de exceso', () => {
    const v = evaluarPeso(450 * 1024);
    expect(v.ok).toBe(false);
    expect(v.mensaje).toBe('Se superó el presupuesto de peso de 200 KB: 450.0 KB medidos, 250.0 KB de exceso');
    expect(PRESUPUESTO_BYTES).toBe(204800);
  });
});
