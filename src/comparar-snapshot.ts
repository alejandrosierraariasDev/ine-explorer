import { readFileSync } from 'node:fs';
import type { Comparar } from './comparar.js';

/** Respuesta precalculada de «comparar territorios» (public/data/comparar/ipc-general.json), tal como está en disco. */
export const COMPARAR_JSON: string = readFileSync(new URL('../public/data/comparar/ipc-general.json', import.meta.url), 'utf8');

export const COMPARAR: Comparar = JSON.parse(COMPARAR_JSON) as Comparar;

/** Respuesta de «comparar territorios» con la tasa de paro por comunidad autónoma y trimestre (public/data/comparar/paro-ccaa.json). */
export const PARO_JSON: string = readFileSync(new URL('../public/data/comparar/paro-ccaa.json', import.meta.url), 'utf8');
