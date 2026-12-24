import type { DataEntry } from '../src/source.js';
import type { GroupsResp, OperationsResp, TablesResp, ValuesResp } from '../src/steps.js';

/** Respuestas de los 5 pasos del INE, en orden: lo que devuelve cada doble del servidor. */
export type Fixtures = [OperationsResp, TablesResp, GroupsResp, ValuesResp, { results: DataEntry[] }];
