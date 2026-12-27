import { describe, expect, it } from 'vitest';
import { poblacionFixtures, TABLA_CCAA, TABLA_CCAA_SIN_CODIGO, TABLA_NACIONAL_SIN_CODIGO, TABLAS_SEÑUELO } from '../tests/fake-poblacion.js';
import { esCcaaSexoEdad, esComunidad, esNacional, mejorDe, pickTable, pickTableCcaa, pickTableEspana, porSexoYEdad, type TablaPoblacion } from './piramide-data.js';

// FACT-79: la tabla se reconoce por sus dimensiones (sexo y edad) y su ámbito (código o nombre), no por una frase exacta.
const catalogo = (): TablaPoblacion[] => poblacionFixtures()[1].results_by_operation[0]?.tables ?? [];
const t = (Nombre: string, Codigo?: string, Id = 1, Anyo_Periodo_ini?: string): TablaPoblacion => ({ Id, Nombre, FK_Periodicidad: 3, ...(Codigo === undefined ? {} : { Codigo }), ...(Anyo_Periodo_ini === undefined ? {} : { Anyo_Periodo_ini }) });

describe('catálogo real grabado del INE', () => {
  it('España sigue en la misma tabla nacional (56934) y las comunidades van a la de código CCAA_SDET (56940)', () => {
    expect(pickTable(catalogo())?.Id).toBe(56934);
    expect(pickTableEspana(catalogo())?.Id).toBe(56934);
    const ccaa = pickTableCcaa(catalogo());
    expect(ccaa?.Id).toBe(56940);
    expect(ccaa?.Codigo).toBe('CCAA_SDET');
  });
});

describe('porSexoYEdad', () => {
  it('vale con cualquier puntuación entre sexo y edad', () => {
    expect(porSexoYEdad('Población residente por fecha, sexo y edad')).toBe(true);
    expect(porSexoYEdad('Población residente por fecha, sexo, edad')).toBe(true);
    expect(porSexoYEdad('Población residente por fecha, sexo, grupo de edad y comunidad autónoma')).toBe(true);
    expect(porSexoYEdad('Población por SEXO y grupo quinquenal de EDAD')).toBe(true);
  });
  it('necesita sexo y edad', () => {
    expect(porSexoYEdad('Población por edad')).toBe(false);
    expect(porSexoYEdad('Población por sexo')).toBe(false);
  });
  it.each(['generación', 'nacionalidad', 'país', 'nacimiento', 'extranjer', 'viviendas', 'islas', 'grandes grupos', 'municipio', 'provincia'])('excluye «%s»', (x) => {
    expect(porSexoYEdad(`Población por sexo y edad y ${x}`)).toBe(false);
    expect(porSexoYEdad(`Población por sexo y edad y ${x.toUpperCase()}`)).toBe(false);
  });
});

describe('ámbito', () => {
  it('comunidad: código que empieza por CCAA o el nombre lo dice', () => {
    expect(esComunidad(t('Población', 'CCAA_SDET'))).toBe(true);
    expect(esComunidad(t('Población', 'ccaa'))).toBe(true);
    expect(esComunidad(t('Población', 'X_CCAA'))).toBe(false);
    expect(esComunidad(t('Población', 'NAC_SDET'))).toBe(false);
    expect(esComunidad(t('Población'))).toBe(false);
    expect(esComunidad(t('Población por comunidad autónoma'))).toBe(true);
    expect(esComunidad(t('Población por COMUNIDAD'))).toBe(true);
    expect(esComunidad(t('Población. Ciudades AUTÓNOMAS'))).toBe(true);
  });
  it.each(['comunidad', 'autónoma', 'provincia', 'municipio', 'islas'])('nacional: no si el nombre dice «%s»', (x) => {
    expect(esNacional(t(`Población por ${x}`))).toBe(false);
    expect(esNacional(t(`Población por ${x.toUpperCase()}`))).toBe(false);
  });
});

describe('tablas con los nombres que sirve el INE (sin código)', () => {
  it('la de comunidades se reconoce como de comunidad y no como nacional', () => {
    expect(esCcaaSexoEdad(TABLA_CCAA_SIN_CODIGO)).toBe(true);
    expect(esCcaaSexoEdad(TABLA_CCAA)).toBe(true);
    expect(esNacional(TABLA_CCAA_SIN_CODIGO)).toBe(false);
    expect(pickTable([TABLA_CCAA_SIN_CODIGO, TABLA_CCAA])).toBeUndefined();
  });
  it('la nacional sin código se reconoce como nacional y no como de comunidad', () => {
    expect(pickTable([TABLA_CCAA_SIN_CODIGO, TABLA_NACIONAL_SIN_CODIGO])?.Id).toBe(TABLA_NACIONAL_SIN_CODIGO.Id);
    expect(pickTableCcaa([TABLA_NACIONAL_SIN_CODIGO, TABLA_CCAA_SIN_CODIGO])?.Id).toBe(TABLA_CCAA_SIN_CODIGO.Id);
    expect(pickTableCcaa([TABLA_NACIONAL_SIN_CODIGO])).toBeUndefined();
  });
  it('no elige las de nacionalidad ni las de generación', () => {
    expect(pickTable(TABLAS_SEÑUELO)).toBeUndefined();
    expect(pickTableCcaa(TABLAS_SEÑUELO.map((x) => ({ ...x, Codigo: 'CCAA_SDET' })))).toBeUndefined();
    expect(pickTableEspana(TABLAS_SEÑUELO)).toBeUndefined();
  });
  it('España sin tabla nacional usa la de comunidades; con nacional, la nacional', () => {
    expect(pickTableEspana([...TABLAS_SEÑUELO, TABLA_CCAA_SIN_CODIGO])?.Id).toBe(TABLA_CCAA_SIN_CODIGO.Id);
    expect(pickTableEspana([TABLA_CCAA_SIN_CODIGO, TABLA_NACIONAL_SIN_CODIGO])?.Id).toBe(TABLA_NACIONAL_SIN_CODIGO.Id);
  });
});

describe('mejorDe', () => {
  it('la quinquenal primero y, a igualdad, la de serie más larga; sin año, al final', () => {
    expect(mejorDe([t('a', undefined, 1, '1971'), t('quinquenal', undefined, 2, '2002')])?.Id).toBe(2);
    expect(mejorDe([t('a', undefined, 1, '2002'), t('a', undefined, 2, '1990')])?.Id).toBe(2);
    expect(mejorDe([t('a', undefined, 1), t('a', undefined, 2, '2010')])?.Id).toBe(2);
    expect(mejorDe([])).toBeUndefined();
  });
});
