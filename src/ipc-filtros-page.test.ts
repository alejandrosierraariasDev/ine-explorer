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
    expect(campo({ id: 'i', testid: 't' }, 'E', [['a', 'A'], ['b', 'B']], 'b')).toBe('<label for="i">E</label><select id="i" data-testid="t"><option value="a">A</option><option value="b" selected>B</option></select>');
    const html = filtrosHtml(TERRITORIOS, ['2023'], 'Madrid', '2023');
    expect(html).toContain('data-testid="filtro-territorio"');
    expect(html).toContain('data-testid="filtro-periodo"');
    expect(html).toContain('<label for="ipc-territorio" data-testid="filtro-cambio-ipc">');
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
    expect(w.document.querySelector('[data-testid="vista-principal"] h2')?.textContent).toBe('IPC');
    const vista = w.document.querySelector('[data-testid="vista-principal"]') as HTMLElement;
    expect(vista.style.display).toBe('grid');
    expect(vista.style.gap).toBe('var(--space-4)');
    expect(vista.style.minWidth).toBe('0px');
    expect(vista.parentElement?.id).toBe('ipc');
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
    expect(w.document.querySelector('[data-testid="vista-principal"]')).toBeNull();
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

});

describe('filtros del IPC: «Ver todo» y dirección compartida', () => {
  it('«Ver todo» quita el periodo de la dirección y del selector', () => {
    const w = pagina('https://sitio.test/?periodo=2023&territorio=Madrid').window;
    montarFiltros(w.document, w, TERRITORIOS);
    const llamadas: unknown[][] = [];
    const push = w.history.pushState.bind(w.history);
    w.history.pushState = (s: unknown, t: string, u?: string | URL | null) => {
      llamadas.push([s, t]);
      push(s, t, u);
    };
    (w.document.getElementById('rel-todo') as HTMLElement).click();
    expect(valor(w, 'ipc-periodo')).toBe('');
    expect((w.document.getElementById('ipc-periodo') as HTMLSelectElement).selectedIndex).toBe(0);
    expect(w.location.search).toBe('?territorio=Madrid');
    expect(llamadas).toEqual([[null, '']]);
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

describe('filtros del IPC: marcado exacto', () => {
  it('filtrosHtml: grupo con nombre accesible, etiquetas, opciones y aviso', () => {
    expect(filtrosHtml(['España', 'Madrid'], ['2023'], 'Madrid', '')).toBe(
      '<div class="rel-zoom" role="group" aria-label="Filtros del IPC" data-testid="filtros-ipc">' +
        '<label for="ipc-territorio" data-testid="filtro-cambio-ipc">Territorio</label><select id="ipc-territorio" data-testid="filtro-territorio"><option value="España">España</option><option value="Madrid" selected>Madrid</option></select>' +
        '<label for="ipc-periodo">Periodo</label><select id="ipc-periodo" data-testid="filtro-periodo"><option value="" selected>Todo</option><option value="2023">2023</option></select>' +
        '</div><p class="notice" id="ipc-filtro-aviso" data-testid="ipc-filtro-aviso">Solo hay datos del IPC del total nacional: se muestra España.</p>',
    );
  });
  it('valido: solo un valor de la lista; null y lo demás dan cadena vacía', () => {
    expect([valido('Madrid', TERRITORIOS), valido('España', TERRITORIOS), valido(null, TERRITORIOS), valido('', TERRITORIOS)]).toEqual(['Madrid', 'España', '', '']);
  });
  it('los filtros van delante de «Desde» y «Hasta», seguidos del aviso', () => {
    const w = pagina().window;
    montarFiltros(w.document, w, TERRITORIOS);
    const grupo = (w.document.getElementById('rel-desde') as HTMLElement).parentElement as HTMLElement;
    expect(grupo.previousElementSibling?.id).toBe('ipc-filtro-aviso');
    expect(grupo.firstElementChild?.id).toBe('rel-desde');
  });
});

describe('filtros del IPC: montaje sin piezas y sin periodo', () => {
  const sin = (quitar: string): boolean => {
    const w = pagina().window;
    w.document.querySelector(quitar)?.remove();
    return montarFiltros(w.document, w, TERRITORIOS);
  };
  it('sin «Desde», sin «Hasta» o sin su grupo no monta', () => {
    expect([sin('#rel-desde'), sin('#rel-hasta'), sin('#rel-todo')]).toEqual([false, false, true]);
    const w = pagina().window;
    w.document.querySelector('.rel-zoom')?.removeAttribute('class');
    expect(montarFiltros(w.document, w, TERRITORIOS)).toBe(false);
    expect(w.document.getElementById('ipc-territorio')).toBeNull();
  });
  it('sin periodo en la dirección no toca «Desde» ni «Hasta» ni avisa al gráfico', () => {
    const w = pagina().window;
    let avisos = 0;
    w.document.getElementById('rel-desde')?.addEventListener('change', () => avisos++);
    montarFiltros(w.document, w, TERRITORIOS);
    expect([avisos, valor(w, 'rel-desde'), valor(w, 'rel-hasta')]).toEqual([0, '2022-11', '2022-11']);
  });
  it('España en la dirección: el selector la muestra y el aviso sigue oculto', () => {
    const w = pagina('https://sitio.test/?territorio=Espa%C3%B1a').window;
    montarFiltros(w.document, w, TERRITORIOS);
    expect(valor(w, 'ipc-territorio')).toBe('España');
    expect((w.document.getElementById('ipc-filtro-aviso') as HTMLElement).hidden).toBe(true);
  });
  it('quitar el último filtro deja la dirección sin consulta', () => {
    const w = pagina('https://sitio.test/index.html?periodo=2023').window;
    montarFiltros(w.document, w, TERRITORIOS);
    (w.document.getElementById('rel-todo') as HTMLElement).click();
    expect(w.location.href).toBe('https://sitio.test/index.html');
  });
});
