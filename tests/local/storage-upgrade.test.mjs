import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { DB_NAME, DB_VERSION } from '../../js/local-db.js';

const origin = 'http://localhost:4779';
const root = new URL('../../', import.meta.url);
const mime = { js: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' };

async function browserFixture(t) {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.NTK_TEST_CHROMIUM ? { executablePath: process.env.NTK_TEST_CHROMIUM } : {})
  });
  t.after(() => browser.close());
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true });
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/older-tab') return route.fulfill({ contentType: 'text/html', body: '<h1>Older Studio tab</h1>' });
    const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    try {
      const body = await readFile(new URL(path, root));
      return route.fulfill({ body, contentType: mime[path.split('.').at(-1)] || 'application/json' });
    } catch {
      return route.fulfill({ status: 404, body: 'Not configured' });
    }
  });
  return context;
}

test('Studio gives instructions for an older tab and resumes safely after it closes', async (t) => {
  const context = await browserFixture(t);
  const old = await context.newPage();
  await old.goto(origin + '/older-tab');
  await old.evaluate(async ({ name, version }) => {
    globalThis.olderConnection = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name, version);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('documents').put({ id: 'preserved', memo: 'Keep existing data' }, 'preserved');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }, { name: DB_NAME, version: DB_VERSION - 1 });

  const page = await context.newPage();
  // DOMContentLoaded may wait for app.js's pending top-level await.
  await page.goto(origin, { waitUntil: 'commit' });
  await page.getByRole('heading', { name: 'Close older Invoice Studio tabs' }).waitFor();
  assert.equal(await page.locator('#app').evaluate((app) => app.inert), true);
  await old.close();
  await page.waitForFunction(() => document.querySelector('#app')?.children.length > 0 && !document.querySelector('#local-storage-notice'));
  const saved = await page.evaluate(async () => (await import('/js/local-db.js')).get('documents', 'preserved'));
  assert.deepEqual(saved, { id: 'preserved', memo: 'Keep existing data' });
});

test('Older running Studio releases its connection and exports unsaved draft text before reload', async (t) => {
  const context = await browserFixture(t);
  const olderStudio = await context.newPage();
  await olderStudio.goto(origin);
  await olderStudio.locator('[data-route="quick"]').first().click();
  const item = olderStudio.locator('#guestItems [data-gfield="description"]').first();
  await item.fill('Unsaved draft text');
  const newer = await context.newPage();
  await newer.goto(origin + '/older-tab');
  await newer.evaluate(({ name, version }) => new Promise((resolve, reject) => {
    const request = indexedDB.open(name, version);
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onblocked = () => reject(new Error('The old Studio should close without blocking'));
    request.onerror = () => reject(request.error);
  }), { name: DB_NAME, version: DB_VERSION + 1 });
  await olderStudio.getByRole('heading', { name: 'Invoice Studio was updated in another tab' }).waitFor();
  assert.equal(await item.inputValue(), 'Unsaved draft text');
  const downloadPromise = olderStudio.waitForEvent('download');
  await olderStudio.getByRole('button', { name: 'Download draft copy' }).click();
  const download = await downloadPromise;
  const recovered = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(recovered.kind, 'manual-draft-copy');
  assert.ok(recovered.draftFields.some(({ value }) => value === 'Unsaved draft text'));
});
