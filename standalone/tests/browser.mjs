import assert from 'node:assert/strict';
import { mkdir, readdir } from 'node:fs/promises';
import { test, before, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';
import { chromium } from 'playwright-core';
import AxeBuilder from '@axe-core/playwright';

const configFile = fileURLToPath(new URL('../vite.config.js', import.meta.url));
let server, browser, address;
before(async () => {
  if (process.env.NEON_PREVIEW) {
    server = await preview({ configFile, preview: { host: '127.0.0.1', port: 0 } });
  } else {
    server = await createServer({ configFile, server: { host: '127.0.0.1', port: 0 } });
    await server.listen();
  }
  const port = server.httpServer.address().port;
  address = 'http://127.0.0.1:' + port + (process.env.PAGES_BASE || '/');
  browser = await chromium.launch({ channel: process.env.NEON_CHROMIUM || 'msedge', args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
});
after(async () => {
  await browser?.close();
  if (server?.close) await server.close();
  else if (server?.httpServer?.listening) await new Promise(resolve => server.httpServer.close(resolve));
});

test('persistent audio through 24 same-document navigations and back/forward', async () => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
  const failures = [];
  page.on('pageerror', error => failures.push(error.message));
  await page.goto(address);
  await page.getByRole('button', { name: 'Play demo signal' }).first().click();
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.15);
  await page.getByRole('slider', { name: 'Radio volume' }).press('Home');
  for (let i = 0; i < 37; i++) await page.getByRole('slider', { name: 'Radio volume' }).press('ArrowRight');
  await page.getByRole('button', { name: 'Mute radio' }).click();
  await page.evaluate(() => {
    window.originalAudio = document.querySelector('audio');
    window.audioEvents = [];
    window.originalSource = window.originalAudio.currentSrc;
    for (const type of ['pause', 'loadstart', 'emptied', 'error']) window.originalAudio.addEventListener(type, () => window.audioEvents.push(type));
  });
  const link = (name) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name });
  for (let i = 0; i < 4; i++) {
    await page.locator('.identity').click();
    await link('Work').click();
    await page.getByRole('link', { name: 'PAL Community project details', exact: true }).click();
    await link('Plugins').click();
    await link('Radio').click();
    await link('Advertising').click();
  }
  await page.goBack();
  await page.getByRole('heading', { name: 'Broadcast studio' }).waitFor();
  await page.goForward();
  await page.getByRole('heading', { name: 'Commercial gallery' }).waitFor();
  assert.deepEqual(await page.evaluate(() => ({
    identical: document.querySelector('audio') === window.originalAudio,
    count: document.querySelectorAll('audio').length,
    playing: !window.originalAudio.paused,
    sameSource: window.originalAudio.currentSrc === window.originalSource,
    volume: window.originalAudio.volume,
    muted: window.originalAudio.muted,
    events: window.audioEvents,
  })), { identical: true, count: 1, playing: true, sameSource: true, volume: 0.37, muted: true, events: [] });
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  assert.equal(await page.locator('audio').getAttribute('src'), null);
  await page.reload();
  await page.getByRole('heading', { name: 'Commercial gallery' }).waitFor();
  assert.deepEqual(failures, []);
  await page.close();
});

test('playback errors and direct route', async () => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  await page.route('**/*test-signal*.wav', r => r.fulfill({ status: 404 }));
  await page.goto(address + '#/radio');
  await page.getByRole('heading', { name: 'Broadcast studio' }).waitFor();
  await page.locator('.radio-play').click();
  await page.getByRole('status').filter({ hasText: 'Playback unavailable' }).waitFor();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Local demo signal' }).waitFor();
  await page.close();
});

test('mobile menu, reduced motion, plugin demos and ad interactions', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(address);
  await page.getByRole('heading', { name: 'Built to be different.' }).waitFor();
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  assert.deepEqual((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => v.id), []);
  await page.getByRole('button', { name: 'Menu', exact: true }).tap();
  await page.getByRole('navigation').getByRole('link', { name: 'Plugins' }).tap();
  await page.getByRole('button', { name: /Countdown Timer/ }).tap();
  await page.getByRole('status').filter({ hasText: 'Countdown Timer connected' }).waitFor();
  assert.equal(await page.locator('.countdown-ring').count(), 4);
  await page.getByText('Configure demo', { exact: true }).click();
  await page.getByLabel('Target date and time (SAST)').fill('2022-03-04T10:00');
  await page.getByRole('button', { name: 'Set demo target' }).click();
  await page.getByText('Countdown complete.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
  assert.equal(await page.locator('.countdown-ring').count(), 0);
  await page.getByRole('button', { name: /Countdown Timer/ }).press('Enter');
  await page.getByText('Countdown complete.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Menu', exact: true }).tap();
  await page.getByRole('navigation').getByRole('link', { name: 'Advertising' }).tap();
  await page.getByRole('heading', { name: 'Commercial gallery' }).waitFor();
  assert.equal(await page.locator('.ad-creative').count(), 6);
  await page.getByRole('button', { name: 'Next creative' }).click();
  await page.getByRole('button', { name: 'Night Frame demo advert, Large leaderboard' }).click();
  await page.getByRole('status').filter({ hasText: '1 clicks' }).waitFor();
  await page.getByLabel('Preview schedule').selectOption('before');
  await page.locator('.ad-creative:disabled').first().waitFor();
  assert.equal(await page.locator('.ad-creative:disabled').count(), 6);
  assert.deepEqual((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => v.id), []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await context.close();
});

test('CardSwap keyboard and buttons, single visible WebGL scene, local visual captures', async () => {
  await mkdir('test-results', { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(address);
  await page.locator('.scene-heat canvas').waitFor({ state: 'visible' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'test-results/neon-arc-desktop.png' });
  await page.getByRole('button', { name: 'Next project' }).click();
  await page.locator('.record-position').filter({ hasText: '02' }).waitFor();
  assert.equal(await page.getByRole('link', { name: /Visit Bentley Credit Control website/ }).getAttribute('href'), 'https://creditcontrol.co.za/');
  await page.locator('.card-swap').press('ArrowLeft');
  await page.locator('.record-position').filter({ hasText: '01' }).waitFor();
  await page.locator('.plugin-lab').scrollIntoViewIfNeeded();
  await page.locator('.scene-mosaic canvas').waitFor({ state: 'visible' });
  assert.equal(await page.locator('canvas').count(), 1);
  await page.getByRole('button', { name: /Shane Radio Station/ }).click();
  await page.screenshot({ path: 'test-results/neon-arc-motherboard.png' });
  assert.deepEqual(errors, []);
  await page.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await mobile.goto(address);
  await mobile.locator('.scene-heat canvas').waitFor({ state: 'visible' });
  await mobile.evaluate(() => document.fonts.ready);
  await mobile.screenshot({ path: 'test-results/neon-arc-mobile.png' });
  await mobile.getByRole('link', { name: /Explore work/ }).tap();
  await mobile.waitForURL('**/#/#selected-work');
  await mobile.waitForFunction(() => document.querySelector('#selected-work').getBoundingClientRect().top < 100);
  await mobile.locator('.record-stage').scrollIntoViewIfNeeded();
  const box = await mobile.locator('.card-swap-slot[data-front]').boundingBox();
  const cdp = await mobile.context().newCDPSession(mobile);
  const midpoint = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [midpoint] });
  for (let i = 1; i <= 7; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: midpoint.x - 14 * i, y: midpoint.y }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await mobile.waitForFunction(() => !document.querySelector('.record-position').textContent.startsWith('01'));
  await mobile.screenshot({ path: 'test-results/neon-arc-mobile-records.png' });
  await mobile.close();
});

test('WebGL fallback and public build contents', async () => {
  const page = await browser.newPage({ viewport: { width: 768, height: 850 } });
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type === 'webgl2' ? null : native.call(this, type, ...args);
    };
  });
  await page.goto(address);
  await page.getByRole('link', { name: /Explore work/ }).waitFor();
  await page.getByRole('link', { name: /Explore work/ }).click();
  await page.getByRole('button', { name: 'Next project' }).click();
  await page.locator('.record-position').filter({ hasText: '02' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await page.close();
  if (process.env.NEON_PREVIEW) {
    const files = await readdir(new URL('../dist/', import.meta.url), { recursive: true });
    assert.ok(files.some(file => file.endsWith('THIRD-PARTY-NOTICES.txt')));
    assert.ok(!files.some(file => /\.php$|\.zip$|CODEX_PROMPT|\.env|references/i.test(file)));
    const screenshots = files.filter(file => file.endsWith('.webp'));
    assert.equal(screenshots.length, 8);
    assert.ok(screenshots.every(file => /(?:pal-community|bentley-credit-control|bentley-attorneys|smile-fm)-(?:720|1280)-/.test(file)));
  }
});

test('Selected Work shows four local screenshots and links to the corresponding live sites', async () => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 850 } });
  const items = [
    ['PAL Community', 'pal-community', 'https://pal.community/'],
    ['Bentley Credit Control', 'bentley-credit-control', 'https://creditcontrol.co.za/'],
    ['Bentley Attorneys', 'bentley-attorneys', 'https://bentleylaw.co.za/'],
    ['Smile FM', 'smile-fm', 'https://smilefm.co.za/'],
  ];
  await page.goto(address);
  const collection = page.locator('#selected-work');
  await collection.scrollIntoViewIfNeeded();
  await collection.locator('.card-swap-slot').last().waitFor();
  assert.equal(await collection.locator('.card-swap-slot').count(), items.length);
  for (const [index, [title, slug, url]] of items.entries()) {
    const active = collection.locator('.card-swap-slot[data-front]');
    const link = collection.getByRole('link', { name: `Visit ${title} website (opens in a new tab)` });
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), url);
    assert.equal(await link.getAttribute('target'), '_blank');
    await active.locator('img').evaluate(img => img.decode());
    assert.ok(await active.locator('img').evaluate((img, id) => img.naturalWidth > 0 && new URL(img.currentSrc).origin === location.origin && img.currentSrc.includes(id), slug));
    if (index < items.length - 1) await collection.getByRole('button', { name: 'Next project' }).click();
  }
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Work' }).click();
  await page.getByRole('link', { name: 'Smile FM project details' }).waitFor();
  assert.equal(await page.locator('.project-list article').count(), 4);
  await page.getByLabel('Filter by category').selectOption('Radio');
  assert.equal(await page.locator('.project-list article').count(), 1);
  await page.getByRole('link', { name: 'Smile FM project details' }).click();
  await page.getByRole('heading', { name: 'Smile FM', exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: /Visit Smile FM website/ }).getAttribute('href'), 'https://smilefm.co.za/');
  await page.goto(address + '#/projects/neon-arc');
  await page.getByRole('heading', { name: 'Neon Arc', exact: true }).waitFor();
  await page.close();
});

test('desktop ad dimensions and same-origin asset requests', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
  const otherOrigins = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== new URL(address).origin) otherOrigins.push(url.origin);
  });
  await page.goto(address + '#/advertising');
  await page.locator('.ad-creative').first().waitFor();
  assert.deepEqual(await page.locator('.ad-creative').evaluateAll(slots => slots.map(slot => {
    const bounds = slot.getBoundingClientRect();
    return [Math.round(bounds.width), Math.round(bounds.height)];
  })), [[970, 90], [728, 90], [300, 250], [160, 600], [300, 600], [320, 50]]);
  assert.deepEqual(otherOrigins, []);
  await page.close();
});
