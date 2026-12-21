import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { createApp } from '../../src/server.js';
import { fakeMcp, longFixtures } from '../fake.js';

let app: Server;
let origin: string;

test.beforeAll(async () => {
  app = createApp({ url: 'http://mcp.test/mcp', fetcher: fakeMcp(longFixtures).fetcher });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
test.afterAll(() => {
  app.close();
});

test('desde la portada se abre el documento de «serie» con sus parámetros y campos', async ({ page }) => {
  await page.goto(`${origin}/`);
  await page.getByTestId('serie-doc-enlace').click();
  await expect(page).toHaveURL(/serie/);
  await expect(page.getByTestId('serie-doc-parametros')).toBeVisible();
  expect(await page.getByTestId('serie-doc-campo').count()).toBeGreaterThan(0);
});
