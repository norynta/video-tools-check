import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import path from 'node:path';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => browser?.close());

async function open(t) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(async () => {
    if (!t.passed) console.log(await page.locator('#msg').textContent().catch(() => ''));
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://localhost') return route.abort();
    return route.fulfill({ path: path.join('www', url.pathname) });
  });
  await page.addInitScript(() => {
    window.Capacitor = { PluginHeaders: [{ name: 'Phone', methods: [{ name: 'addListener' }] }], nativeCallback: () => '1' };
  });
  await page.goto('https://localhost/try/video/auto-captions/index.html');
  await page.waitForSelector('[data-sample]');
  return page;
}

for (const platform of ['ios', 'android']) {
  test(platform + ' pass registers, orders, verifies, finishes and restores', async t => {
    const page = await open(t);
    const actions = await page.evaluate(async platform => {
      const calls = [], handlers = {};
      const when = {};
      for (const event of ['approved', 'verified', 'finished', 'productUpdated', 'receiptsReady']) {
        when[event] = f => { handlers[event] = f; return when; };
      }
      const item = { pricing: { price: 'TEST' }, getOffer: () => ({ order: () => calls.push('order') }) };
      window.Capacitor.getPlatform = () => platform;
      window.CdvPurchase = {
        Platform: { APPLE_APPSTORE: 'ios', GOOGLE_PLAY: 'android' },
        ProductType: { NON_CONSUMABLE: 'permanent' },
        store: {
          register: products => calls.push(...products), when: () => when,
          initialize: async () => {}, get: id => id === 'clipwren_pass' && item,
          owned: id => window.paid && id === 'clipwren_pass',
          restorePurchases: () => calls.push('restore')
        }
      };
      document.dispatchEvent(new Event('deviceready'));
      handlers.receiptsReady();
      const offer = window.nativeApp.offer('Free');
      const [buy, restore] = offer.querySelectorAll('button');
      calls.push(window.nativeApp.pro, buy.textContent);
      buy.click();
      handlers.approved({ verify: () => calls.push('verify') });
      handlers.verified({ finish: () => calls.push('finish') });
      handlers.finished();
      calls.push(localStorage.getItem('clipwren_pass'));
      restore.click();
      window.unlock = () => { window.paid = true; handlers[platform === 'ios' ? 'finished' : 'receiptsReady'](); };
      return calls;
    }, platform);
    assert.deepEqual(actions, [{ id: 'clipwren_pass', type: 'permanent', platform },
      false, 'Clipwren Pass · TEST', 'order', 'verify', 'finish', null, 'restore']);
    await Promise.all([page.waitForEvent('load'), page.evaluate(() => window.unlock())]);
    assert.equal(await page.evaluate(() => window.nativeApp.pro), true);
    await page.click('[data-sample]');
    await page.waitForSelector('#make:enabled');
    assert.equal(await page.locator('#offer').textContent(), '');
    assert.equal(await page.locator('#cv').evaluate(c => Math.min(c.width, c.height)), 1080);
    if (platform === 'ios') {
      await page.locator('#fields section input[type=range]').last().fill('0.4');
      await page.click('#make');
      await page.waitForSelector('#result video', { timeout: 60000 });
      assert.match(await page.locator('#result').textContent(), /1080/);
    }
  });
}

test('trim, reorder, caption and encode two clips in the phone layout', async t => {
  const page = await open(t);
  await page.click('[data-sample]');
  await page.waitForSelector('#make:enabled');
  assert.match(await page.locator('#offer').textContent(), /720p/);
  await page.locator('section input[multiple][accept="video/*"]').setInputFiles('www/try/video/sample.bin');
  await page.getByText('Earlier', { exact: true }).click();
  const sliders = page.locator('section.pickfile input[type=range], #fields section input[type=range]');
  await sliders.evaluateAll(inputs => inputs.forEach((input, i) => {
    input.value = [1, 1.5, 0, 0.75][i];
    input.dispatchEvent(new Event('input'));
  }));
  await page.waitForFunction(() => document.querySelector('#note').textContent.includes('1.25'));
  await page.evaluate(() => {
    const Worker = window.Worker;
    window.Worker = class {
      constructor(url, options) { if (!String(url).includes('ai-worker.js')) return new Worker(url, options); }
      postMessage({ id }) {
        this.onmessage({ data: { id, done: { words: [{ w: 'Wave', a: 0, b: 0.4 }, { w: 'Jump', a: 1, b: 1.4 }] } } });
      }
    };
  });
  await page.getByText('Only write the captions', { exact: true }).click();
  await page.waitForFunction(() => document.querySelector('textarea').value.includes('Wave'));
  await page.locator('label').filter({ hasText: 'Word highlight' }).locator('select').selectOption('#57f2e0');
  await page.locator('label').filter({ hasText: 'Caption timing' }).locator('input').fill('150');
  await page.waitForSelector('#make:enabled');
  await page.click('#make');
  await page.waitForFunction(() => document.querySelector('#result video') || document.querySelector('#msg.err'), null, { timeout: 60000 });
  assert.match(await page.locator('#result').textContent(), /720/, await page.locator('#msg').textContent());
  const frames = await page.locator('#result video').evaluate(async video => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const samples = [];
    for (const time of [0.03, 0.25, 0.75]) {
      const seek = new Promise(resolve => video.onseeked = resolve);
      video.currentTime = time;
      await seek;
      g.drawImage(video, 0, 0, 1280, 720);
      const data = g.getImageData(0, 360, 1280, 300).data;
      let count = 0, x = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (Math.abs(data[i] - 87) < 25 && Math.abs(data[i + 1] - 242) < 25 && Math.abs(data[i + 2] - 224) < 25) {
          count++;
          x += (i / 4) % 1280;
        }
      }
      samples.push({ count, center: x / count });
    }
    return { duration: video.duration, samples };
  });
  assert.ok(Math.abs(frames.duration - 1.25) < 0.08, JSON.stringify(frames));
  const [before, first, second] = frames.samples;
  assert.ok(first.count > before.count + 100 && second.count > before.count + 100, JSON.stringify(frames));
  assert.ok(first.center < second.center, JSON.stringify(frames));
  await page.getByText('Remove', { exact: true }).first().click();
  await page.waitForFunction(() => document.querySelector('#note').textContent.includes('0.75'));
});
