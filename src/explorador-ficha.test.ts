import { describe, expect, it } from 'vitest';
import { abrirLang, enIngles } from '../tests/lang-dom.js';
import { conFichaExp, datoFichaExp, fichaExp, fichaHtmlExp, fuentesHtmlExp, pintarExp, type CargadorExp, type ElementoExp, type PeticionExp } from './explorador-view.js';

// FACT-108: el Explorador muestra, bajo la fuente del IPC, su último dato mensual y la fecha de actualización de su tabla.
const FICHA = { ultimo_dato: { periodo: '2024-03', texto: 'marzo 2024' }, actualizacion: { fecha: '2026-12-19', texto: '19/12/2026' } };
const ULTIMO = '<div class="exp-ficha-par"><dt>Último dato</dt><dd><time data-testid="explorador-ultimo-dato" datetime="2024-03">marzo 2024</time></dd></div>';
const ACT = '<div class="exp-ficha-par"><dt>Actualización</dt><dd><time data-testid="explorador-actualizacion" datetime="2026-12-19">19/12/2026</time></dd></div>';
const FUENTES = fuentesHtmlExp(['IPC', 'Ocupados totales'], ['INE – Índice de Precios de Consumo (https://www.ine.es/jaxiT3/Tabla.htm?t=76125)', 'INE – EPA']);
const pet = (a: string, b: string): PeticionExp => ({ a, b, nombreA: a === 'ipc' ? 'IPC' : 'Ocupados totales', nombreB: b === 'ipc' ? 'IPC' : 'Ocupados totales', orden: [a, b], vigente: () => true });

describe('ficha del IPC en el Explorador: marcado', () => {
  it('cada par, con su texto en un <time> con la fecha ISO y su marca', () => {
    expect(datoFichaExp(FICHA, 'ultimo_dato', 'periodo', 'Último dato')).toBe(ULTIMO);
    expect(datoFichaExp(FICHA, 'actualizacion', 'fecha', 'Actualización')).toBe(ACT);
  });
  it('escapa el texto y la fecha', () => {
    expect(datoFichaExp({ x: { texto: '<b>', f: '"1"' } }, 'x', 'f', 'E')).toBe('<div class="exp-ficha-par"><dt>E</dt><dd><time data-testid="explorador-x" datetime="&quot;1&quot;">&lt;b&gt;</time></dd></div>');
  });
  it('sin el par, o con su texto o su fecha que no son cadenas, nada', () => {
    for (const f of [null, undefined, {}, 3, { ultimo_dato: null }, { ultimo_dato: { texto: 'marzo 2024' } }, { ultimo_dato: { periodo: '2024-03' } }, { ultimo_dato: { texto: 1, periodo: '2024-03' } }, { ultimo_dato: { texto: 'm', periodo: 2 } }]) {
      expect(datoFichaExp(f, 'ultimo_dato', 'periodo', 'Último dato')).toBe('');
    }
  });
  it('la ficha agrupa los dos pares en una lista de definiciones; sin ninguno, vacía', () => {
    expect(fichaHtmlExp(FICHA)).toBe(`<dl class="exp-ficha" data-testid="explorador-ficha">${ULTIMO}${ACT}</dl>`);
    expect(fichaHtmlExp({ actualizacion: FICHA.actualizacion })).toBe(`<dl class="exp-ficha" data-testid="explorador-ficha">${ACT}</dl>`);
    expect(fichaHtmlExp({})).toBe('');
    expect(fichaHtmlExp(null)).toBe('');
  });
  it('va al final de la fuente del indicador, no de la otra', () => {
    const html = conFichaExp(FUENTES, 'IPC', FICHA);
    const [ipc, otra] = html.split('</li>');
    expect(ipc).toContain(`${fichaHtmlExp(FICHA)}`);
    expect(ipc?.endsWith(fichaHtmlExp(FICHA))).toBe(true);
    expect(otra).not.toContain('exp-ficha');
    expect(conFichaExp(FUENTES, 'Ocupados totales', FICHA).split('</li>')[1]?.endsWith(fichaHtmlExp(FICHA))).toBe(true);
  });
  it('sin la fuente de ese nombre o sin ficha, la vista no cambia', () => {
    expect(conFichaExp(FUENTES, 'Tasa de paro', FICHA)).toBe(FUENTES);
    expect(conFichaExp(FUENTES, 'IPC', {})).toBe(FUENTES);
    expect(conFichaExp('<p>x</p>', 'IPC', FICHA)).toBe('<p>x</p>');
    const solo = '<span class="exp-fuente-nombre">IPC</span></li>';
    expect(conFichaExp(solo, 'IPC', FICHA)).toBe(`<span class="exp-fuente-nombre">IPC</span>${fichaHtmlExp(FICHA)}</li>`);
  });
});

/** Cargador que apunta las rutas y responde con `ficha` (o falla si es un Error). */
function cargador(ficha: unknown): CargadorExp & { pedidas: string[] } {
  const pedidas: string[] = [];
  const f = (ruta: string): Promise<unknown> => {
    pedidas.push(ruta);
    return ficha instanceof Error ? Promise.reject(ficha) : Promise.resolve(ficha);
  };
  return Object.assign(f, { pedidas });
}

describe('ficha del IPC en el Explorador: cuándo se pide', () => {
  it('con el IPC como A o como B y un gráfico con fuentes, la pide y la pone bajo la fuente del IPC', async () => {
    for (const [a, b] of [['ipc', 'ocupados-total'], ['ocupados-total', 'ipc']] as const) {
      const c = cargador(FICHA);
      expect(await fichaExp(c, pet(a, b), FUENTES)).toBe(conFichaExp(FUENTES, 'IPC', FICHA));
      expect(c.pedidas).toEqual(['data/ipc-ficha.json']);
    }
  });
  it('sin el IPC en el par, o sin gráfico (sin fuentes), no pide nada', async () => {
    for (const [p, html] of [[pet('ocupados-total', 'poblacion'), FUENTES], [pet('ipc', 'ocupados-total'), '<p>aviso</p>']] as const) {
      const c = cargador(FICHA);
      expect(await fichaExp(c, p, html)).toBe(html);
      expect(c.pedidas).toEqual([]);
    }
  });
  it('si la ficha no se puede leer (fallo o 404), la vista queda igual', async () => {
    expect(await fichaExp(cargador(new Error('x')), pet('ipc', 'ocupados-total'), FUENTES)).toBe(FUENTES);
    expect(await fichaExp(cargador(null), pet('ipc', 'ocupados-total'), FUENTES)).toBe(FUENTES);
  });
  it('pintarExp dibuja la vista con la ficha', async () => {
    const periodos = ['2024', '2025', '2026'];
    const cruce = (p: string, i: number) => ({ periodo: p, territorios: [{ nombre: 'España', valor_a: i + 1, valor_b: (i + 1) * 3 }], fuente: 'F1; F2' });
    const cargar: CargadorExp = (ruta) => {
      if (ruta === 'data/ipc-ficha.json') return Promise.resolve(FICHA);
      if (ruta.endsWith('periodos.json')) return Promise.resolve({ periodos, cruces: Object.fromEntries(periodos.map((p, i) => [p, cruce(p, i)])) });
      return Promise.resolve(null);
    };
    const salida: ElementoExp = { value: '', innerHTML: '', addEventListener: () => undefined };
    expect(await pintarExp(salida, cargar, pet('ipc', 'ocupados-total'))).toBe(true);
    expect(salida.innerHTML).toContain(fichaHtmlExp(FICHA));
    expect(salida.innerHTML).toContain('data-chart-type="lineas"');
  });
});

const textos = (d: Document, sel: string): string[] => [...d.querySelectorAll(sel)].map((e) => String(e.textContent));

describe('fechas de la ficha según el idioma (REQ-FECHA-1/2/3)', () => {
  it('en español «marzo de 2024» y «19/12/2026»; en inglés «March 2024» y «12/19/2026»; y vuelta, sin restos', () => {
    const p = abrirLang(`<main>${conFichaExp(FUENTES, 'IPC', FICHA)}</main>`);
    const fechas = (): string[] => textos(p.d, '.exp-ficha time');
    expect(fechas()).toEqual(['marzo de 2024', '19/12/2026']);
    p.en();
    expect(fechas()).toEqual(['March 2024', '12/19/2026']);
    expect(textos(p.d, '.exp-ficha dt')).toEqual(['Latest data point', 'Updated']);
    expect(String(p.d.body.textContent)).not.toMatch(/marzo|19\/12\/2026/);
    p.es();
    expect(fechas()).toEqual(['marzo de 2024', '19/12/2026']);
    expect(String(p.d.body.textContent)).not.toMatch(/March|12\/19\/2026/);
  });
});

describe('detalle de un punto del Explorador en inglés', () => {
  it('traduce el periodo o territorio y los dos indicadores; las cifras se escriben en inglés (FACT-107)', () => {
    expect(enIngles(['2025: IPC 2,7; Ocupados totales 22911,8', 'Andalucía: Tasa de paro −12,3; Renta neta media 13000', 'Madrid, Comunidad de: Población 7000,5; IPC -1'])).toEqual([
      '2025: CPI 2.7; Total employed people 22,911.8',
      'Andalusia: Unemployment rate −12.3; Average net income 13,000',
      'Community of Madrid: Population 7,000.5; CPI -1',
    ]);
  });
  it('si un nombre no es un indicador conocido, o la forma no es la del detalle, se queda tal cual (salvo las cifras)', () => {
    const t = ['2025: Otra cosa 2,7; IPC 1', '2025: IPC 2,7; Otra 1', '2025: IPC 2,7', 'x2025: IPC a; Población 1'];
    expect(enIngles(t)).toEqual(['2025: Otra cosa 2.7; IPC 1', '2025: IPC 2.7; Otra 1', '2025: IPC 2.7', 'x2025: IPC a; Población 1']);
  });
});
