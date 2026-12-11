import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';
import { mp3Duration, privateLibrary, rangeFor, wavDuration } from '../scripts/vinyl-media.mjs';
import { verifyArtifact } from '../scripts/audit-vinyl.mjs';

const configFile = fileURLToPath(new URL('../vite.config.js', import.meta.url));
const privateDir = process.env.NEON_VINYL_PRIVATE_DIR;
const staticBase = process.env.PAGES_BASE || '/';
let browser;
let dev, production, local, publicBuild;

before(async () => {
  browser = await chromium.launch({ channel: process.env.NEON_CHROMIUM || 'msedge', args: ['--mute-audio'] });
  dev = await createServer({ configFile, server: { host: '127.0.0.1', port: 0 } });
  await dev.listen();
  local = 'http://127.0.0.1:' + dev.httpServer.address().port + staticBase;
  production = await preview({ configFile, preview: { host: '127.0.0.1', port: 0 } });
  publicBuild = 'http://127.0.0.1:' + production.httpServer.address().port + staticBase;
  await mkdir('test-results', { recursive: true });
});

after(async () => {
  await browser?.close();
  await dev?.close();
  await production?.close();
});

test('physical duration, checksums, permitted media and fail-closed artifact audit', async () => {
  const frame = Buffer.alloc(417);
  frame.writeUInt32BE(0xfffb9000);
  const oversize = Buffer.concat(Array(1150).fill(frame));
  assert.throws(() => mp3Duration(oversize), /30 seconds/);
  assert.throws(() => mp3Duration(Buffer.from('broken')), /Invalid Layer III frame/);
  assert.deepEqual(rangeFor('bytes=-30', 100), [70, 99]);
  assert.equal(rangeFor('bytes=5-6,7-8', 100), null);
  assert.equal(rangeFor('bytes=150-', 100), null);
  assert.throws(() => privateLibrary(fileURLToPath(new URL('../dist/', import.meta.url))), /ENOENT/);

  const signal = await readFile(new URL('../apps/static/src/test-signal.wav', import.meta.url));
  assert.equal(wavDuration(signal), 24);
  verifyArtifact('demo.wav', signal);
  assert.throws(() => verifyArtifact('fixture.mp3', oversize), /rights approval/);
  const oversizedWav = Buffer.concat([signal, Buffer.alloc(32_000 * 7)]);
  oversizedWav.writeUInt32LE(oversizedWav.length - 8, 4);
  oversizedWav.writeUInt32LE(oversizedWav.length - 44, 40);
  assert.throws(() => wavDuration(oversizedWav), /30 seconds/);
  if (privateDir) {
    for (const { clip, cover, duration } of privateLibrary(privateDir)) {
      assert.ok(duration > 29.8 && duration <= 30);
      for (const entry of [clip, cover]) {
        assert.throws(() => verifyArtifact('renamed.dat', entry.bytes), /private Vinyl Room/);
        assert.throws(() => verifyArtifact('renamed.dat', entry.bytes, false), /private Vinyl Room/);
      }
    }
  }
});

test('public build shows unavailable previews and serves no private assets', async () => {
  const page = await browser.newPage();
  try {
    const requested = [];
    page.on('request', request => requested.push(request.url()));
    await page.goto(publicBuild + '#/vinyl-room');
    await page.getByRole('heading', { name: 'The Vinyl Room' }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Play Sky' }).isDisabled(), true);
    await selectMode(page, 'Playlist');
    assert.equal(await page.locator('.vinyl-table tbody tr').count(), process.env.NEON_VINYL_PUBLIC_DEMO === '1' ? 4 : 3);
    assert.equal(await page.locator('.vinyl-room img, .vinyl-room [download]').count(), 0);
    assert.equal(await page.locator('audio').count(), 1);
    assert.ok(!requested.some(request => /__vinyl|\.mp3/.test(request)));
    const response = await page.request.get(publicBuild + '__vinyl/1nonly-sky/audio');
    assert.doesNotMatch(response.headers()['content-type'] || '', /^audio/);
    if (process.env.NEON_VINYL_PUBLIC_DEMO === '1') {
      await page.getByRole('button', { name: /Original demo signal Neon Arc/ }).click();
      await page.getByRole('button', { name: 'Play Original demo signal' }).click();
      await playing(page);
      assert.equal(await page.locator('audio').evaluate(audio => audio.duration), 24);
      assert.equal(await dock(page).getByRole('slider', { name: 'Seek preview' }).getAttribute('max'), '24');
      assert.match(await page.locator('audio').evaluate(audio => audio.currentSrc), /test-signal[^/]*\.wav$/);
    }
  } finally { await page.close(); }
});

async function selectMode(page, mode) {
  await page.getByRole('group', { name: 'Collection view' }).getByRole('button', { name: mode, exact: true }).click();
}
const selection = page => page.getByRole('complementary', { name: 'Selected record' });
const dock = page => page.getByRole('region', { name: 'Vinyl Room player' });
const playing = page => page.waitForFunction(() => {
  const audio = document.querySelector('audio');
  return !audio.paused && audio.currentTime > 0.15;
});
const navigate = (page, name) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name, exact: true }).click();

async function exercisePlayback(page, home, radioLabel) {
  await page.getByRole('heading', { name: 'The Vinyl Room' }).waitFor();
  await page.getByRole('button', { name: radioLabel }).click();
  await playing(page);
  await page.evaluate(() => { window.audioIdentity = document.querySelector('audio'); });
  await selectMode(page, 'Vinyl Rack');
  await page.locator('.vinyl-stage .card-swap').press('ArrowRight');
  await selection(page).getByRole('heading', { name: 'Violence Suppressor' }).waitFor();
  assert.match(await page.locator('audio').evaluate(audio => audio.currentSrc), /test-signal/);
  await selection(page).getByRole('button', { name: 'Play Violence Suppressor' }).click();
  await dock(page).getByRole('status').filter({ hasText: 'Playing' }).waitFor();
  await playing(page);
  const source = await page.locator('audio').evaluate(audio => {
    window.previewBaseline = { time: audio.currentTime, resets: [] };
    for (const type of ['loadstart', 'emptied', 'abort', 'seeking']) {
      audio.addEventListener(type, () => window.previewBaseline.resets.push(type));
    }
    return audio.currentSrc;
  });
  await dock(page).getByRole('slider', { name: 'Preview volume' }).fill('0.39');
  await dock(page).getByRole('button', { name: 'Mute preview' }).click();
  await selectMode(page, 'Playlist');
  await page.getByRole('searchbox', { name: 'Search tracks' }).fill('Selene');
  assert.equal(await page.locator('.vinyl-table tbody tr').count(), 1);
  await page.getByRole('combobox', { name: 'Sort by' }).selectOption('artist');
  await page.getByRole('button', { name: /Selene Night Tapes/ }).click();
  await dock(page).getByRole('status').filter({ hasText: 'Selected: Selene' }).waitFor();

  await navigate(page, 'Radio');
  await page.getByRole('heading', { level: 1, name: 'Broadcast studio' }).waitFor();
  await navigate(page, 'Vinyl Room');
  await page.getByRole('table', { name: 'Vinyl Room playlist' }).waitFor();
  await page.screenshot({ path: 'test-results/vinyl-' + home + '-playlist.png' });
  const media = await page.locator('audio').evaluate(audio => ({
    same: audio === window.audioIdentity, source: audio.currentSrc, time: audio.currentTime,
    volume: audio.volume, muted: audio.muted, playing: !audio.paused, loop: audio.loop,
  }));
  assert.deepEqual({ ...media, time: undefined }, {
    same: true, source, time: undefined, volume: 0.39, muted: true, playing: true, loop: false,
  });
  const baseline = await page.evaluate(() => window.previewBaseline);
  assert.ok(media.time >= baseline.time && media.time < 30);
  assert.deepEqual(baseline.resets, []);
  const seek = dock(page).getByRole('slider', { name: 'Seek preview' });
  assert.ok(Number(await seek.getAttribute('max')) <= 30);
  await seek.fill('29.79');
  await dock(page).getByRole('status').filter({ hasText: 'Preview ended' }).waitFor();
  assert.equal(await page.locator('audio').evaluate(audio => audio.paused), true);
  assert.equal(await page.locator('audio').evaluate(audio => audio.currentSrc), source);
  await dock(page).getByRole('button', { name: 'Replay Violence Suppressor' }).click();
  await playing(page);
  assert.ok(await page.locator('audio').evaluate(audio => audio.currentTime < 5));
  await dock(page).getByRole('button', { name: 'Play Selene' }).click();
  await dock(page).getByRole('status').filter({ hasText: 'Playing' }).waitFor();
  assert.notEqual(await page.locator('audio').evaluate(audio => audio.currentSrc), source);
  await dock(page).getByRole('button', { name: 'Pause Selene' }).click();
  await dock(page).getByRole('status').filter({ hasText: 'Paused' }).waitFor();
  assert.equal(await page.locator('audio').evaluate(audio => audio.paused), true);
  await dock(page).getByRole('button', { name: 'Play Selene' }).click();
  await dock(page).getByRole('status').filter({ hasText: 'Playing' }).waitFor();
  await dock(page).getByRole('button', { name: 'Radio', exact: true }).click();
  await page.waitForFunction(() => {
    const audio = document.querySelector('audio');
    return audio === window.audioIdentity && audio.currentSrc.includes('test-signal') && !audio.paused;
  });
  assert.equal(await page.locator('audio').count(), 1);
  assert.equal(await page.locator('audio[controls], .vinyl-room a[download], .vinyl-transport a[download]').count(), 0);
  return source;
}

test('loopback preview serves verified byte ranges and keeps the one audio element across views', { skip: !privateDir }, async () => {
  const page = await browser.newPage();
  const path = local + '__vinyl/';
  try {
    const catalog = await (await page.request.get(path + 'library')).json();
    assert.deepEqual(catalog.map(track => track.id), ['1nonly-sky', 'irving-force-violence-suppressor', 'night-tapes-selene']);
    for (const track of catalog) {
      const base = new URL(local).origin;
      const partial = await page.request.get(base + track.source, { headers: { Range: 'bytes=0-639' } });
      const cover = await page.request.get(base + track.artUrl);
      assert.equal(partial.status(), 206);
      assert.equal((await partial.body()).length, 640);
      assert.equal(cover.headers()['content-type'], 'image/webp');
      assert.equal(partial.headers()['cache-control'], 'private, no-store');
      assert.equal(track.publicDistributionApproved, false);
    }
    assert.equal((await page.request.get(path + 'library', { headers: { Origin: 'https://example.org' } })).status(), 404);
    assert.equal((await page.request.get(path + 'made-up/audio')).status(), 404);
    assert.equal((await page.request.get(path + '1nonly-sky/audio', { headers: { Range: 'bytes=900000-' } })).status(), 416);
    page.setDefaultTimeout(9000);
    await page.goto(local + '#/vinyl-room');
    await exercisePlayback(page, 'static', 'Play demo signal');
  } finally { await page.close(); }
});

test('mobile swipe and reduced motion keep selection and failed playback separate', { skip: !privateDir }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await page.route('**/__vinyl/**/audio', request => request.abort());
    page.setDefaultTimeout(9000);
    await page.goto(local + '#/vinyl-room');
    await selectMode(page, 'Vinyl Rack');
    await page.locator('.vinyl-stage').scrollIntoViewIfNeeded();
    const initial = page.locator('.vinyl-stage .card-swap-slot[data-front]');
    const box = await initial.boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const midpoint = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [midpoint] });
    for (let i = 1; i <= 7; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: midpoint.x - 14 * i, y: midpoint.y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await selection(page).getByRole('heading', { name: 'Violence Suppressor' }).waitFor();
    assert.equal(await page.locator('audio').evaluate(audio => audio.paused && !audio.currentSrc), true);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Next sleeve' }).click();
    await selection(page).getByRole('heading', { name: 'Selene' }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: 'test-results/vinyl-static-mobile.png' });
    await selection(page).getByRole('button', { name: 'Play Selene' }).click();
    await dock(page).getByRole('status').filter({ hasText: 'Playback unavailable' }).waitFor();
  } finally { await page.close(); }
});
