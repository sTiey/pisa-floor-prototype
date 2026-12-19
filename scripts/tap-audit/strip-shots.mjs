// The tile strip's motion, every way it is used (Tai 2026-12-12), in pictures at a tenth of the speed:
// opening · a card pressed and let go (the tile laid, the strip going) · a swipe up held, then let go · the catalog
// put away with a tap on the dim. SHOTS=<folder> node scripts/tap-audit/strip-shots.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5199, strictPort: false } });
await server.listen();
const URL = server.resolvedUrls.local[0] + '?demo';
const out = process.env.SHOTS;
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto(URL);
await p.waitForFunction(() => !!window.__tap);
await p.evaluate(() => window.__tap.plan('condo', { tiles: true }));
await p.reload();
await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
await p.evaluate(() => window.__tap.settle());
const cdp = await ctx.newCDPSession(p);
await cdp.send('Animation.enable');
const slow = (r) => cdp.send('Animation.setPlaybackRate', { playbackRate: r });
const clip = { x: 0, y: 844 - 260, width: 390, height: 260 };
const series = async (name, times) => {
  let past = 0;
  for (const ms of times) {
    await p.waitForTimeout((ms - past) * 10);
    past = ms;
    await p.screenshot({ path: path.join(out, `${name}-${String(ms).padStart(3, '0')}.png`), clip });
  }
};
const tapSpot = async (id) => {
  await p.evaluate(() => window.__tap.settle());
  const at = await p.evaluate((id) => window.__tap.spot(id), id);
  if (!at) throw new Error(`no spot ${id}: ${JSON.stringify(await p.evaluate(() => window.__tap.targets().filter((t) => t.layer === '3d').map((t) => t.id)))}`);
  await p.touchscreen.tap(at.x, at.y);
};
// the tile step, then a room tapped: the strip comes up
await tapSpot('dom:step:2');
await p.waitForTimeout(800);
if (await p.$('.shop-float')) {
  await p.touchscreen.tap(195, 120);
  await p.waitForTimeout(600);
}
await slow(0.1);
await tapSpot('room:r2');
await series('open', [30, 80, 140, 220, 320]);
await slow(1);
await p.waitForTimeout(400);
// a card pressed (held), then let go: it springs, the tile is laid, the strip goes
const card = await p.evaluate(() => { const r = document.querySelector('.shop-strip.mini .shop-card:not(.on) .shop-pick').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...card, id: 1 }] });
await p.waitForTimeout(200);
await p.screenshot({ path: path.join(out, 'press-held.png'), clip });
// at full speed (the strip's going is timed in real ms), a frame-by-frame log of the cards as it goes
await p.evaluate(() => {
  window.__g = [];
  const t0 = performance.now();
  const f = () => {
    const c = [...document.querySelectorAll('.shop-strip.mini .shop-card')].slice(0, 4);
    const float = document.querySelector('.shop-float');
    window.__g.push({ t: Math.round(performance.now() - t0), leaving: float?.classList.contains('leaving') ?? null, cards: c.map((x) => { const cs = getComputedStyle(x); return `${(+cs.opacity).toFixed(2)}@${new DOMMatrix(cs.transform).f.toFixed(0)}`; }).join(' '), pick: (() => { const q = document.querySelector('.shop-pick.released, .shop-pick.pressing'); return q ? new DOMMatrix(getComputedStyle(q).transform).a.toFixed(3) + q.className.replace('shop-pick', '') : ''; })() });
    if (performance.now() - t0 < 500) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await p.waitForTimeout(600);
for (const g of await p.evaluate(() => window.__g)) console.log('  go', g.t, g.leaving, g.cards, g.pick);
await p.waitForTimeout(500);
console.log('strip after pick:', !!(await p.$('.shop-float')));
// open again; a swipe up held halfway, then let go past the line: the next look
await tapSpot('room:r2');
await p.waitForTimeout(700);
const s = await p.evaluate(() => { const r = document.querySelector('.shop-strip.mini').getBoundingClientRect(); return { x: r.x + 150, y: r.y + r.height / 2 }; });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...s, id: 1 }] });
for (let k = 1; k <= 6; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: s.x, y: s.y - k * 5, id: 1 }] }); await p.waitForTimeout(16); }
await p.screenshot({ path: path.join(out, 'swipe-held-30.png'), clip });
for (let k = 7; k <= 12; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: s.x, y: s.y - k * 5, id: 1 }] }); await p.waitForTimeout(16); }
await p.screenshot({ path: path.join(out, 'swipe-held-60.png'), clip });
await slow(0.1);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await series('swipe', [30, 80, 140, 220, 320]);
await slow(1);
console.log('look now:', await p.evaluate(() => document.querySelector('.shop-hint')?.textContent));
// a short swipe (not far enough): back where it was
await p.waitForTimeout(400);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...s, id: 1 }] });
for (let k = 1; k <= 4; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: s.x, y: s.y - k * 6, id: 1 }] }); await p.waitForTimeout(16); }
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await p.waitForTimeout(600);
console.log('short swipe, strip transform after:', await p.evaluate(() => document.querySelector('.shop-strip.mini').style.transform || 'none'), 'look:', await p.evaluate(() => document.querySelector('.shop-dots .on') && [...document.querySelectorAll('.shop-dots i')].findIndex((i) => i.classList.contains('on'))));
// the catalog, put away with a tap on the dim
await p.evaluate(() => document.querySelector('.shop-float .sr-only').click());
await p.waitForTimeout(600);
console.log('catalog open:', !!(await p.$('.cat')));
await p.evaluate(() => {
  window.__c = [];
  const t0 = performance.now();
  const f = () => {
    const c = document.querySelector('.cat'), q = document.querySelector('.cat-panel');
    window.__c.push(c ? `${Math.round(performance.now() - t0)} dim ${(+getComputedStyle(c).opacity).toFixed(2)} panel ${(+getComputedStyle(q).opacity).toFixed(2)}@${new DOMMatrix(getComputedStyle(q).transform).f.toFixed(0)}` : `${Math.round(performance.now() - t0)} gone`);
    if (performance.now() - t0 < 400) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
await p.touchscreen.tap(8, 400);
await p.waitForTimeout(500);
let lastC = '';
for (const c of await p.evaluate(() => window.__c)) { const k = c.replace(/^\d+ /, ''); if (k !== lastC) console.log('  cat', c); lastC = k; }
console.log('catalog after dim tap:', !!(await p.$('.cat')));
console.log('errors:', errs.length ? errs : 'none');
await b.close();
await server.close();
