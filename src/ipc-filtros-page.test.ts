import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { conAyudantesDeMutacion } from '../tests/stryker-jsdom.js';
import { aniosDe, campo, consulta, envolverVista, filtrosHtml, iniciarFiltros, IPC_FILTROS_SCRIPT, montarFiltros, TERRITORIOS, valido } from './ipc-filtros-page.js';

const MESES = ['2022-11', '2022-12', '2023-01', '2023-02', '2023-12', '2024-01'];

function pagina(url = 'https://sitio.test/index.html', conSeccion = true): JSDOM {
  const opts = MESES.map((m) => `<option value="${m}">${m}</option>`).join('');
  const seccion = `<section id="ipc"><h2>IPC</h2><div class="rel-zoom"><select id="rel-desde">${opts}</select><select id="rel-hasta">${opts}</select><button id="rel-todo">Todo</button></div></section>`;
  return new JSDOM(`<body><main>${conSeccion ? seccion : ''}</main></body>`, { url, runScripts: 'outside-only' });
}

function cambiar(w: JSDOM['window'], id: string, valor: string): void {
  const sel = w.document.getElementById(id) as HTMLSelectElement;
  sel.value = valor;
  sel.dispatchEvent(new w.Event('change'));
}

const valor = (w: JSDOM['window'], id: string): string => (w.document.getElementById(id) as HTMLSelectElement).value;

describe('ayudas de la dirección', () => {
  it('consulta pone, cambia y quita parámetros', () => {
    expect(consulta('', { territorio: 'Madrid' })).toBe('?territorio=Madrid');
    expect(consulta('?territorio=Madrid', { periodo: '2023' })).toBe('?territorio=Madrid&periodo=2023');
    expect(consulta('?territorio=Madrid&periodo=2023', { territorio: '' })).toBe('?periodo=2023');
    expect(consulta('?periodo=2023', { periodo: '' })).toBe('');
    expect(consulta('?territorio=Madrid', { territorio: 'Cataluña' })).toBe('?territorio=Catalu%C3%B1a');
  });
  it('aniosDe y valido', () => {
    expect(aniosDe(MESES)).toEqual(['2022', '2023', '2024']);
    expect(valido('2023', ['2022', '2023'])).toBe('2023');
    expect(valido('1999', ['2022'])).toBe('');
    expect(valido(null, [''])).toBe('');
  });
  it('campo y filtrosHtml marcan lo elegido y las marcas de prueba', () => {
    expect(campo('i', 't', 'E', [['a', 'A'], ['b', 'B']], 'b')).toBe('<label for="i">E</label><select id="i" data-testid="t"><option value="a">A</option><option value="b" selected>B</option></select>');
    const html = filtrosHtml(TERRITORIOS, ['2023'], 'Madrid', '2023');
    expect(html).toContain('data-testid="ipc-filtro-territorio"');
    expect(html).toContain('data-testid="ipc-filtro-periodo"');
    expect(html).toContain('<option value="Madrid" selected>Madrid</option>');
    expect(html).toContain('<option value="2023" selected>2023</option>');
    expect(html).toContain('<option value="">Todo</option>');
    expect(html).not.toContain(' hidden');
    expect(filtrosHtml(TERRITORIOS, [], '', '')).toContain(' hidden>');
  });
});

describe('filtros del IPC: montaje y valores por defecto', () => {
  it('sin sección o sin meses no monta nada', () => {
    const w = pagina(undefined, false).window;
    expect(montarFiltros(w.document, w, TERRITORIOS)).toBe(false);
    const v = pagina().window;
    (v.document.getElementById('rel-desde') as HTMLSelectElement).innerHTML = '';
    expect(montarFiltros(v.document, v, TERRITORIOS)).toBe(false);
    expect(v.document.getElementById('ipc-territorio')).toBeNull();
  });

  it('sin filtros en la dirección deja los valores por defecto y no toca la dirección', () => {
    const w = pagina().window;
    expect(montarFiltros(w.document, w, TERRITORIOS)).toBe(true);
    expect(valor(w, 'ipc-territorio')).toBe('España');
    expect(valor(w, 'ipc-periodo')).toBe('');
    expect(valor(w, 'rel-desde')).toBe('2022-11');
    expect((w.document.getElementById('ipc-filtro-aviso') as HTMLElement).hidden).toBe(true);
    expect(w.location.href).toBe('https://sitio.test/index.html');
    expect(w.document.querySelector('[data-testid="ipc-view"] h2')?.textContent).toBe('IPC');
    expect((w.document.querySelector('[data-testid="ipc-view"]') as HTMLElement).style.display).toBe('contents');
  });

  it('los valores no válidos de la dirección se ignoran', () => {
    const w = pagina('https://sitio.test/?territorio=Atlantida&periodo=1900').window;
    montarFiltros(w.document, w, TERRITORIOS);
    expect(valor(w, 'ipc-territorio')).toBe('España');
    expect(valor(w, 'ipc-periodo')).toBe('');
    expect(valor(w, 'rel-desde')).toBe('2022-11');
  });
});

describe('filtros del IPC: casos límite del montaje', () => {
  it('sin la sección #ipc monta los filtros pero no crea el contenedor de la vista', () => {
    const opts = MESES.map((m) => `<option value="${m}">${m}</option>`).join('');
    const html = `<main><div class="rel-zoom"><select id="rel-desde">${opts}</select><select id="rel-hasta">${opts}</select></div></main>`;
    const w = new JSDOM(`<body>${html}</body>`, { url: 'https://sitio.test/' }).window;
    expect(montarFiltros(w.document, w, TERRITORIOS)).toBe(true);
    expect(w.document.querySelector('[data-testid="ipc-view"]')).toBeNull();
    expect(valor(w, 'ipc-territorio')).toBe('España');
    const v = new JSDOM(`<body>${html}</body>`).window;
    const antes = v.document.body.innerHTML;
    envolverVista(v.document);
    expect(v.document.body.innerHTML).toBe(antes);
  });

  it('sin territorios el selector de territorio queda vacío y el de periodo existe', () => {
    const w = pagina().window;
    expect(montarFiltros(w.document, w, [])).toBe(true);
    const terr = w.document.getElementById('ipc-territorio') as HTMLSelectElement;
    expect(terr.options).toHaveLength(0);
    expect(terr.value).toBe('');
    expect(w.document.getElementById('ipc-periodo')).not.toBeNull();
  });
});

describe('filtros del IPC: cambios de filtro y dirección', () => {
  it('cambiar territorio y periodo cambia la dirección y acumula los filtros', () => {
    const w = pagina().window;
    montarFiltros(w.document, w, TERRITORIOS);
    cambiar(w, 'ipc-territorio', 'Madrid');
    expect(w.location.href).toBe('https://sitio.test/index.html?territorio=Madrid');
    expect((w.document.getElementById('ipc-filtro-aviso') as HTMLElement).hidden).toBe(false);
    cambiar(w, 'ipc-periodo', '2023');
    expect(w.location.href).toBe('https://sitio.test/index.html?territorio=Madrid&periodo=2023');
    expect(valor(w, 'rel-desde')).toBe('2023-01');
    expect(valor(w, 'rel-hasta')).toBe('2023-12');
    cambiar(w, 'ipc-territorio', 'España');
    expect(w.location.search).toBe('?periodo=2023');
    expect((w.document.getElementById('ipc-filtro-aviso') as HTMLElement).hidden).toBe(true);
  });

  it('el cambio de periodo avisa a «Desde» para que el gráfico se redibuje', () => {
    const w = pagina().window;
    montarFiltros(w.document, w, TERRITORIOS);
    let avisos = 0;
    w.document.getElementById('rel-desde')?.addEventListener('change', () => avisos++);
    cambiar(w, 'ipc-periodo', '2024');
    expect(avisos).toBe(1);
  });

  it('«Ver todo» quita el periodo de la dirección y del selector', () => {
    const w = pagina('https://sitio.test/?periodo=2023&territorio=Madrid').window;
    montarFiltros(w.document, w, TERRITORIOS);
    (w.document.getElementById('rel-todo') as HTMLElement).click();
    expect(valor(w, 'ipc-periodo')).toBe('');
    expect(w.location.search).toBe('?territorio=Madrid');
  });

  it('una dirección con filtros deja el mismo territorio, periodo y tramo', () => {
    const w = pagina('https://sitio.test/?territorio=Madrid&periodo=2023#x').window;
    montarFiltros(w.document, w, TERRITORIOS);
    expect(valor(w, 'ipc-territorio')).toBe('Madrid');
    expect(valor(w, 'ipc-periodo')).toBe('2023');
    expect(valor(w, 'rel-desde')).toBe('2023-01');
    expect(valor(w, 'rel-hasta')).toBe('2023-12');
    expect((w.document.getElementById('ipc-filtro-aviso') as HTMLElement).hidden).toBe(false);
    cambiar(w, 'ipc-periodo', '2024');
    expect(w.location.href).toBe('https://sitio.test/?territorio=Madrid&periodo=2024#x');
  });
});

describe('filtros del IPC: arranque y script publicado', () => {
  it('espera a que aparezca la sección y monta una sola vez', async () => {
    const w = pagina(undefined, false).window;
    iniciarFiltros(w.document, w, TERRITORIOS);
    expect(w.document.getElementById('ipc-territorio')).toBeNull();
    w.document.querySelector('main')!.appendChild(w.document.createElement('p'));
    await new Promise((r) => setTimeout(r, 0));
    expect(w.document.getElementById('ipc-territorio')).toBeNull();
    w.document.querySelector('main')!.innerHTML = pagina().window.document.querySelector('main')!.innerHTML;
    await new Promise((r) => setTimeout(r, 0));
    expect(w.document.querySelectorAll('#ipc-territorio')).toHaveLength(1);
    (w.document.getElementById('rel-desde') as HTMLSelectElement).innerHTML += '<option>2025-01</option>';
    await new Promise((r) => setTimeout(r, 0));
    expect(w.document.querySelectorAll('#ipc-territorio')).toHaveLength(1);
  });

  it('con la sección ya presente monta en el acto', () => {
    const w = pagina().window;
    iniciarFiltros(w.document, w, TERRITORIOS);
    expect(w.document.getElementById('ipc-territorio')).not.toBeNull();
  });

  it('el script publicado monta los filtros en una página real', () => {
    const w = pagina('https://sitio.test/?periodo=2024').window;
    conAyudantesDeMutacion(w as unknown as Record<string, unknown>, IPC_FILTROS_SCRIPT);
    w.eval(IPC_FILTROS_SCRIPT);
    expect(valor(w, 'ipc-periodo')).toBe('2024');
    expect(Array.from((w.document.getElementById('ipc-territorio') as HTMLSelectElement).options, (o) => o.value)).toEqual(TERRITORIOS);
  });
});
