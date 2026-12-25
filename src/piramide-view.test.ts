import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { PIRAMIDE_SCRIPT, PIRAMIDE_STYLE } from './piramide-page.js';
import { pirError, pirFila, pirHtml, pirLeyenda, pirMax, pirNum, pirPct, pirTexto } from './piramide-view.js';
import type { Piramide } from './piramide.js';
import { fakeMcp } from '../tests/fake.js';
import { ETIQUETAS_PRUEBA, poblacionFixtures } from '../tests/fake-poblacion.js';
import { fetchPiramide } from './piramide-data.js';
import { connect } from './session.js';

const datos: Piramide = {
  territorio: 'España',
  unidad: 'personas',
  fuente: 'INE – Tabla',
  fuente_url: 'https://www.ine.es/t',
  fecha_descarga: '2026-01-02',
  anios: [2002, 2024],
  grupos: [
    { grupo: '0-4', hombres: [100, 50], mujeres: [90, 40] },
    { grupo: '5-9', hombres: [200, 100], mujeres: [180, 80] },
    { grupo: '100+', hombres: [10, 20], mujeres: [12, 24] },
  ],
};

describe('piezas', () => {
  it('formatea y escala', () => {
    expect(pirNum(1234567.4)).toBe('1.234.567');
    expect(pirNum(12)).toBe('12');
    expect(pirMax(datos)).toBe(200);
    expect(pirMax({ ...datos, grupos: [] })).toBe(1);
    expect(pirPct(50, 200)).toBe('25.000%');
    expect(pirTexto('<a href="x">&\'')).toBe('a href=x');
  });
  it('la fila lleva etiqueta y las barras y contornos de los dos lados', () => {
    const f = pirFila(datos.grupos[0] as Piramide['grupos'][number], 200);
    expect(f).toContain('data-testid="piramide-etiqueta-edad">0-4<');
    expect(f).toContain('piramide-barra-hombres" style="width:25.000%"');
    expect(f).toContain('piramide-contorno-hombres" style="width:50.000%"');
    expect(f).toContain('piramide-barra-mujeres" style="width:20.000%"');
    expect(f).toContain('piramide-contorno-mujeres" style="width:45.000%"');
    expect(f).toContain('aria-label="Hombres, 0-4: 50 personas"');
  });
  it('la leyenda tiene dos entradas: último año con barra y primero con contorno', () => {
    const l = pirLeyenda([2002, 2024]);
    expect(l.indexOf('2024')).toBeLessThan(l.indexOf('2002'));
    expect(l).toContain('pir-marca-barra" data-testid="piramide-leyenda-marca-barra"></span>2024');
    expect(l).toContain('pir-marca-contorno" data-testid="piramide-leyenda-marca-contorno"></span>2002');
    expect(pirError()).toContain('No se han podido cargar');
  });
});

function montar(html: string, respuesta: () => Promise<unknown>): Promise<JSDOM> {
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true } as ConstructorParameters<typeof JSDOM>[1]);
  const w = dom.window as unknown as { fetch: unknown; eval: (s: string) => void };
  w.fetch = respuesta;
  w.eval(PIRAMIDE_SCRIPT);
  return new Promise((r) => setTimeout(() => r(dom), 20));
}
const resp = (cuerpo: unknown, estado: string | null = null, ok = true) => () => Promise.resolve({ ok, status: ok ? 200 : 503, headers: { get: () => estado }, json: () => Promise.resolve(cuerpo) });

describe('script de la pirámide', () => {
  it('en «Relaciones» pone el bloque en su hueco, con las filas de arriba abajo (la edad mayor arriba) y su hoja', async () => {
    const dom = await montar('<body><div id="relaciones-piramide"></div></body>', resp(datos));
    const d = dom.window.document;
    expect([...d.querySelectorAll('[data-testid="piramide-etiqueta-edad"]')].map((e) => e.textContent)).toEqual(['100+', '5-9', '0-4']);
    expect(d.querySelectorAll('[data-testid="piramide-leyenda-entrada"]')).toHaveLength(2);
    expect(d.querySelector('[data-testid="piramide"]')?.textContent).toContain('Hombres');
    expect(d.head.innerHTML).toContain('--pir-etiqueta');
    expect(d.querySelectorAll('.pir-aviso')).toHaveLength(0);
  });
  it('con los 21 grupos «De N a M años» del INE dibuja 21 filas y dos entradas de leyenda', async () => {
    const fake = fakeMcp(poblacionFixtures);
    const completa = await fetchPiramide(await connect({ url: 'http://mcp', fetcher: fake.fetcher }), new Date('2026-12-25T10:00:00Z'));
    const d = (await montar('<body><div id="relaciones-piramide"></div></body>', resp(completa))).window.document;
    expect([...d.querySelectorAll('[data-testid="piramide-etiqueta-edad"]')].map((e) => e.textContent)).toEqual([...ETIQUETAS_PRUEBA].reverse());
    expect(d.querySelectorAll('[data-testid="piramide-barra-hombres"]')).toHaveLength(21);
    expect(d.querySelectorAll('[data-testid="piramide-contorno-mujeres"]')).toHaveLength(21);
    expect([...d.querySelectorAll('[data-testid="piramide-leyenda-entrada"]')].map((e) => e.textContent)).toEqual(['2024', '2021']);
  });
  it('avisa con el último dato bueno cuando la descarga falló', async () => {
    const dom = await montar('<body><div id="relaciones-piramide"></div></body>', resp(datos, JSON.stringify({ ultima_descarga: '2026-01-02', fallo: true })));
    expect(dom.window.document.querySelector('.pir-aviso')?.textContent).toContain('02/01/2026');
    const sin = await montar('<body><div id="relaciones-piramide"></div></body>', resp(datos, 'no json'));
    expect(sin.window.document.querySelectorAll('.pir-aviso')).toHaveLength(0);
  });
  it('si la petición falla dice que no hay datos', async () => {
    const dom = await montar('<body><div id="relaciones-piramide"></div></body>', resp({}, null, false));
    expect(dom.window.document.querySelector('[data-testid="piramide-aviso"]')).not.toBeNull();
  });
  it('en la portada espera a que otros scripts creen la sección y se añade a su tarjeta', async () => {
    const dom = new JSDOM('<body><main></main></body>', { runScripts: 'outside-only', pretendToBeVisual: true } as ConstructorParameters<typeof JSDOM>[1]);
    const w = dom.window as unknown as { fetch: unknown; eval: (s: string) => void };
    w.fetch = resp(datos);
    w.eval(PIRAMIDE_SCRIPT);
    await new Promise((r) => setTimeout(r, 10));
    dom.window.document.querySelector('main')?.insertAdjacentHTML('beforeend', '<section id="relaciones"></section>');
    await new Promise((r) => setTimeout(r, 10));
    expect(dom.window.document.querySelector('[data-testid="piramide"]')).toBeNull();
    dom.window.document.querySelector('#relaciones')?.insertAdjacentHTML('beforeend', '<div class="oc-card"></div>');
    await new Promise((r) => setTimeout(r, 20));
    expect(dom.window.document.querySelector('#relaciones .oc-card [data-testid="piramide"]')).not.toBeNull();
  });
  it('sin sección ni hueco no pone nada (sigue esperando)', async () => {
    const dom = await montar('<body><main></main></body>', resp(datos));
    expect(dom.window.document.querySelector('[data-testid="piramide"]')).toBeNull();
    expect(dom.window.document.head.innerHTML).not.toContain('--pir-etiqueta');
  });
  it('la hoja solo usa tokens', () => {
    expect(PIRAMIDE_STYLE).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });
});
