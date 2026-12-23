import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { PARO_PATH } from '../../src/comparar.js';
import { HEAT_SCRIPT } from '../../src/heatmap-page.js';
import { HEAT_SCRIPT_PATH } from '../../src/heatmap-view.js';
import { createApp } from '../../src/server.js';
import { fakeMcp, fixtures } from '../fake.js';

async function get(path: string): Promise<{ status: number; type: string | null; text: string }> {
  const app = createApp({ url: 'u', fetcher: fakeMcp(fixtures).fetcher }).listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`);
    return { status: res.status, type: res.headers.get('content-type'), text: await res.text() };
  } finally {
    app.close();
  }
}

describe('cuadrícula de calor servida por la app', () => {
  it('sirve la consulta «comparar territorios» de la tasa de paro tal como está publicada', async () => {
    const r = await get(PARO_PATH);
    expect(r.status).toBe(200);
    expect(r.type).toBe('application/json; charset=utf-8');
    expect(r.text).toBe(readFileSync('public/data/comparar/paro-ccaa.json', 'utf8'));
  });
  it('sirve el script de la cuadrícula y la página lo enlaza', async () => {
    const script = await get(HEAT_SCRIPT_PATH);
    expect(script.status).toBe(200);
    expect(script.type).toBe('text/javascript; charset=utf-8');
    expect(script.text).toBe(HEAT_SCRIPT);
    expect((await get('/relaciones.html')).text).toContain('<script src="relaciones-calor.js" defer></script>');
  });
});
