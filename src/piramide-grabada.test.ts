import { beforeAll, describe, expect, it } from 'vitest';
import { piramideGrabada } from './grabado.js';
import { TERRITORIOS } from './ocupados.js';
import { ANIOS_GRABADOS, FECHA_GRABACION_POB_ANIOS, ficherosPobDe, hayGrabada, paresGrabados, piramideGrabadaDe, semillaDe } from './piramide-grabada.js';

// FACT-94: cada territorio del selector de la pirámide tiene sus respuestas grabadas del MCP real del INE con cuatro años.
beforeAll(async () => {
  await piramideGrabadaDe('espana');
}, 30_000);

describe('respuestas grabadas de la población de cada territorio', () => {
  it('España: los dos primeros pasos comunes y los de la tabla nacional', () => {
    expect(ficherosPobDe('espana')).toEqual(['pob-anios/step1.json', 'pob-anios/step2.json', 'pob-anios/espana/step3.json', 'pob-anios/espana/step4.json', 'pob-anios/espana/step5.json']);
  });
  it('una comunidad: los pasos de la tabla de comunidades y su propio paso 5', () => {
    expect(ficherosPobDe('la-rioja')).toEqual(['pob-anios/step1.json', 'pob-anios/step2.json', 'pob-anios/ccaa/step3.json', 'pob-anios/ccaa/step4.json', 'pob-anios/ccaa/step5/la-rioja.json']);
  });
  it('un territorio que no es del selector no tiene respuestas', () => {
    expect(ficherosPobDe('atlantida')).toBeUndefined();
  });
  it('los años grabados y el día de grabación', () => {
    expect(ANIOS_GRABADOS).toEqual([1971, 1991, 2011, 2026]);
    expect(FECHA_GRABACION_POB_ANIOS.toISOString()).toBe('2026-12-29T00:00:00.000Z');
  });
  it('hay grabada de un territorio con sus años por defecto o con dos años grabados; no de otros años ni territorios', () => {
    expect([hayGrabada('cataluna'), hayGrabada('cataluna', [1991, 2026]), hayGrabada('espana', [2026, 1971])]).toEqual([true, true, true]);
    expect([hayGrabada('cataluna', [1990, 2026]), hayGrabada('cataluna', [1991, 2025]), hayGrabada('atlantida'), hayGrabada('atlantida', [1991, 2026])]).toEqual([false, false, false, false]);
  });
  it('pares de los ficheros fijos: los años grabados distintos, en los dos órdenes', () => {
    expect(paresGrabados()).toEqual([
      [1971, 1991], [1971, 2011], [1971, 2026],
      [1991, 1971], [1991, 2011], [1991, 2026],
      [2011, 1971], [2011, 1991], [2011, 2026],
      [2026, 1971], [2026, 1991], [2026, 2011],
    ]);
  });
});

describe('pirámide grabada de un territorio', () => {
  it('España con sus años por defecto: la misma que la grabada de siempre, con los cuatro años que elegir', async () => {
    const p = await piramideGrabadaDe('espana');
    const antes = await piramideGrabada();
    expect([p.territorio, p.anios, p.anios_disponibles, p.fecha_descarga]).toEqual(['España', [1971, 2026], [1971, 1991, 2011, 2026], '2026-12-29']);
    expect(p.grupos).toEqual(antes.grupos);
    expect(p.fuente_url).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=56934');
  });
  it('Cataluña con 1991 y 2011: su nombre, sus años y la tabla de comunidades', async () => {
    const p = await piramideGrabadaDe('cataluna', [1991, 2011]);
    expect([p.territorio, p.anios, p.grupos.length, p.fuente_url]).toEqual(['Cataluña', [1991, 2011], 18, 'https://www.ine.es/jaxiT3/Tabla.htm?t=56940']);
    expect(p.grupos[0]?.grupo).toBe('0-4');
    expect(p.grupos[0]?.hombres[0]).toBeGreaterThan(0);
  });
  it('cada territorio del selector tiene sus respuestas; las de unos cuantos dan pirámides distintas', async () => {
    expect(TERRITORIOS.every(({ slug }) => ficherosPobDe(slug) !== undefined)).toBe(true);
    const muestra = ['andalucia', 'madrid', 'pais-vasco', 'la-rioja'];
    const primeras = await Promise.all(muestra.map(async (slug) => JSON.stringify((await piramideGrabadaDe(slug)).grupos[0])));
    expect(new Set(primeras).size).toBe(muestra.length);
  });
  it('un territorio sin respuestas o un año que no está grabado se rechaza', async () => {
    await expect(piramideGrabadaDe('atlantida')).rejects.toThrow('Sin respuestas grabadas de la población de atlantida');
    await expect(piramideGrabadaDe('cataluna', [1990, 2026])).rejects.toThrow('no trae el año pedido');
  });
  it('dato de partida: la grabada si la hay; si no, ninguno (se espera al INE)', async () => {
    expect(semillaDe('galicia', [1971, 2011])).toBeTypeOf('function');
    expect((await semillaDe('galicia', [1971, 2011])?.())?.anios).toEqual([1971, 2011]);
    expect((await semillaDe('galicia')?.())?.anios).toEqual([1971, 2026]);
    expect(semillaDe('galicia', [2010, 2020])).toBeUndefined();
    expect(semillaDe('atlantida')).toBeUndefined();
  });
});
