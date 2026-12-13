import { describe, expect, it } from 'vitest';
import { buildSource, collectRecs, findById, findKey, idStr, nameOf, resolveFilters, tableUrl } from './source.js';
import { renderPage, renderSources } from './render.js';

const groups = { selected_variables: [{ Id: 155577, Nombre: 'Grupos ECOICOP ver.2' }, { Id: 155578, Nombre: 'Tipo de dato' }] };
const values = {
  results: [
    { table_id: '1', group_id: '155577', selected_values: [{ Id: 304092, FK_Variable: 762, Nombre: 'Índice general' }] },
    { table_id: '1', group_id: '155578', selected_values: [{ Id: 83, FK_Variable: 3, Nombre: 'Índice' }] },
  ],
};
const data = {
  results: [
    {
      source: {
        operation: { id: '25', name: 'Operación IPC' },
        table: { id: '1', name: 'Tabla IPC', url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=1' },
        applied_filters: ['762:304092', '3:83'],
      },
      applied_filters: ['762:304092', '3:83'],
    },
  ],
};
const base = { series: 'ipc', data, operations: [], tables: [], groups, values, ids: {} };

describe('helpers', () => {
  it('finds keys and records', () => {
    expect(findKey([{ a: 1 }, { b: { c: 2 } }], 'c')).toBe(2);
    expect(findKey(5, 'c')).toBeUndefined();
    expect(findKey({ a: [] }, 'z')).toBeUndefined();
    expect(collectRecs([{ x: 1 }, { y: { x: 2 } }], (r) => 'x' in r)).toHaveLength(2);
    expect(collectRecs('s', () => true)).toEqual([]);
  });
  it('names and ids', () => {
    expect(nameOf({ Nombre: 'N' })).toBe('N');
    expect(nameOf({ name: 'n' })).toBe('n');
    expect(nameOf(3)).toBe('');
    expect(idStr({ Id: 4 })).toBe('4');
    expect(idStr({ codigo: 'c' })).toBe('c');
    expect(idStr(null)).toBe('');
    expect(findById([{ Id: 1, Nombre: 'A' }], '1')).toEqual({ Id: 1, Nombre: 'A' });
    expect(findById([{ Id: 1, Nombre: 'A' }], undefined)).toBeUndefined();
    expect(findById([{ Id: 1 }], '1')).toBeUndefined();
    expect(tableUrl('7')).toBe('https://www.ine.es/jaxiT3/Tabla.htm?t=7');
    expect(tableUrl(undefined)).toBe('');
  });
  it('resolves filters', () => {
    expect(resolveFilters(['762:304092', '3:83', '9:9'], groups, values)).toEqual([
      { group: 'Grupos ECOICOP ver.2', value: 'Índice general' },
      { group: 'Tipo de dato', value: 'Índice' },
    ]);
    expect(resolveFilters(undefined, groups, values)).toEqual([]);
  });
});

describe('buildSource', () => {
  it('takes everything from the MCP source', () => {
    expect(buildSource(base)).toEqual({
      series: 'ipc',
      operation: 'Operación IPC',
      table: 'Tabla IPC',
      url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=1',
      filters: [
        { group: 'Grupos ECOICOP ver.2', value: 'Índice general' },
        { group: 'Tipo de dato', value: 'Índice' },
      ],
    });
  });
  it('falls back to the chosen items', () => {
    const s = buildSource({
      series: 'x',
      data: [],
      operations: [{ Id: 25, Nombre: 'Op' }],
      tables: [{ Id: 9, Nombre: 'Tab' }],
      groups: [{ Id: 5, Nombre: 'G' }],
      values: [{ Id: 6, Nombre: 'V' }],
      ids: { operacion: '25', tabla: '9', grupo: '5', valor: '6' },
    });
    expect(s).toEqual({
      series: 'x',
      operation: 'Op',
      table: 'Tab',
      url: 'https://www.ine.es/jaxiT3/Tabla.htm?t=9',
      filters: [{ group: 'G', value: 'V' }],
    });
    expect(buildSource({ ...base, data: [], groups: [], values: [], ids: {} }).filters).toEqual([]);
  });
});

describe('renderSources', () => {
  const s = { series: 'salarios', operation: 'Op <b>', table: 'Tab', url: 'https://www.ine.es/x?t=1&a=2', filters: [{ group: 'Sector', value: 'Servicios' }] };
  it('renders one block per series with link and filters', () => {
    const html = renderSources([s, { ...s, series: 'ipc' }]);
    expect(html.match(/class="source"/g)).toHaveLength(2);
    expect(html).toContain('<h3>Salarios</h3>');
    expect(html).toContain('<h3>IPC</h3>');
    expect(html).toContain('Op &lt;b&gt;');
    expect(html).toContain('<a href="https://www.ine.es/x?t=1&amp;a=2">Tab</a>');
    expect(html).toContain('<li class="filter">Sector: Servicios</li>');
  });
  it('does not link unsafe urls and handles empty', () => {
    expect(renderSources([{ ...s, url: 'javascript:alert(1)' }])).not.toContain('<a ');
    expect(renderSources([{ ...s, url: 'nope' }])).not.toContain('<a ');
    expect(renderSources([{ ...s, series: 'otra' }])).toContain('<h3>otra</h3>');
    expect(renderSources([])).toBe('');
    expect(renderPage('p', '', 'SRC')).toContain('SRC</main>');
  });
});
