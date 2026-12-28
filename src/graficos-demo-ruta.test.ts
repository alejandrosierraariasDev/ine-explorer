import { describe, expect, it } from 'vitest';
import { fakeMcp, fixtures } from '../tests/fake.js';
import { GRAFICOS_DEMO_HTML, GRAFICOS_DEMO_PATH } from './graficos-demo.js';
import { createApp } from './server.js';

describe('ruta de la app', () => {
  it('sirve el ejemplo con y sin barra final', async () => {
    const app = createApp({ url: 'u', fetcher: fakeMcp(fixtures).fetcher }).listen(0);
    try {
      const port = (app.address() as { port: number }).port;
      for (const ruta of [GRAFICOS_DEMO_PATH, `${GRAFICOS_DEMO_PATH}/`]) {
        const res = await globalThis.fetch(`http://127.0.0.1:${port}${ruta}`);
        expect(res.status).toBe(200);
        expect(await res.text()).toBe(GRAFICOS_DEMO_HTML);
      }
    } finally {
      app.close();
    }
  });
});
