/**
 * Cuadrícula de calor de la tasa de paro (INE, EPA) por comunidad autónoma y trimestre, en la página «Relaciones».
 * Es un gráfico del sistema de gráficos (relaciones-view.ts, sección «Mapa de calor»): lee solo la consulta «comparar
 * territorios» (comparar/paro-ccaa.json, que la app sirve desde su capa de datos) y dibuja con ella las 19 filas
 * (17 comunidades, Ceuta y Melilla) y los 12 últimos trimestres, con su leyenda de mínimo y máximo.
 *
 * HEAT_SCRIPT publica tal cual las funciones de HEAT_FUNCTIONS: las piezas comunes del sistema y las del mapa de calor.
 */
import {
  avisoFallo,
  dmy,
  ejeX,
  ejeY,
  etiquetaY,
  frame,
  heatComa,
  heatCapas,
  heatFoco,
  heatTexto,
  heatMarcar,
  heatColocar,
  heatIndicador,
  heatMostrar,
  heatPintar,
  heatMover,
  heatInteractuar,
  heatAvisos,
  heatCell,
  heatColLabels,
  heatConclusion,
  heatMark,
  heatNames,
  heatTable,
  heatColor,
  heatEsc,
  heatControls,
  heatConectar,
  heatHuecos,
  heatFilter,
  heatNum,
  heatLeerSel,
  heatFilas,
  heatAplicar,
  heatDesdeUrl,
  heatConTerritorio,
  heatGuardar,
  heatMensaje,
  heatGrid,
  heatLayout,
  heatLegend,
  heatLegendSvg,
  heatRow,
  heatSvg,
  heatValue,
  heatXMarks,
  isQuarter,
  lastQuarters,
  leerEstado,
  leyenda,
  mountHeatmap,
  n1,
  shortName,
} from './relaciones-view.js';

export {
  heatComa,
  heatCapas,
  heatFoco,
  heatTexto,
  heatMarcar,
  heatColocar,
  heatIndicador,
  heatMostrar,
  heatPintar,
  heatMover,
  heatInteractuar,
  heatAvisos,
  heatCell,
  heatColLabels,
  heatConclusion,
  heatMark,
  heatNames,
  heatTable,
  heatColor,
  heatEsc,
  heatControls,
  heatConectar,
  heatHuecos,
  heatFilter,
  heatNum,
  heatLeerSel,
  heatFilas,
  heatAplicar,
  heatConTerritorio,
  heatDesdeUrl,
  heatGuardar,
  heatMensaje,
  heatGrid,
  heatLayout,
  heatLegend,
  heatLegendSvg,
  heatRow,
  heatSvg,
  heatValue,
  heatXMarks,
  isQuarter,
  lastQuarters,
  mountHeatmap,
  shortName,
};
export type { HeatDoc, HeatEl, HeatEstado, HeatEvento, HeatFiltros, HeatSel, HeatGrid, HeatLayout, HeatNodo, HeatRow, HeatWin } from './relaciones-view.js';

export const HEAT_FUNCTIONS = [n1, frame, ejeX, etiquetaY, ejeY, leyenda, dmy, leerEstado, avisoFallo, heatNum, isQuarter, heatEsc, lastQuarters, heatGrid, heatColor, heatValue, shortName, heatLayout, heatCell, heatRow, heatXMarks, heatLegend, heatLegendSvg, heatSvg, heatAvisos, heatMark, heatColLabels, heatNames, heatTable, heatConclusion, heatHuecos, heatFilter, heatMensaje, heatControls, heatLeerSel, heatFilas, heatAplicar, heatDesdeUrl, heatConTerritorio, heatGuardar, heatConectar, heatComa, heatCapas, heatFoco, heatTexto, heatMarcar, heatColocar, heatIndicador, heatMostrar, heatPintar, heatMover, heatInteractuar, mountHeatmap];

/** Lector de ficheros del mismo sitio: guarda el estado de la descarga en `heatEstado` (no toca el del IPC). */
export const HEAT_LOADER = "function(u){return fetch(u).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);heatEstado=r.headers.get('x-ipc-estado');return r.json()})}";

/** Arranque del script: el estado de la descarga vive en una variable propia del script. */
export const HEAT_BOOT = `var heatEstado=null;mountHeatmap(document,${HEAT_LOADER},window,function(){return heatEstado});`;

export const HEAT_SCRIPT_PATH = '/relaciones-calor.js';
