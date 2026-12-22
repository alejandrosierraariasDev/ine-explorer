import { readFileSync } from 'node:fs';
import { cruceExampleOf, type Cruce, type CruceSource } from './cruce.js';

/** Datos de «cruce» publicados junto a la web, tal como están en disco. */
export const CRUCE_SOURCE: CruceSource = JSON.parse(readFileSync(new URL('../public/data/cruce/indicadores.json', import.meta.url), 'utf8')) as CruceSource;

/** Respuesta del ejemplo real de la documentación: la misma que sirve la app para su petición. */
export const CRUCE_EJEMPLO: Cruce = cruceExampleOf(CRUCE_SOURCE);
