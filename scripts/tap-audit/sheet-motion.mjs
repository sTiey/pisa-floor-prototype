// How the sheet over the bar moves, a frame at a time: up when the name is tapped, down when a name is chosen,
// down when the view is tapped (Tai 2026-12-12). SHOTS=<folder> node scripts/tap-audit/sheet-motion.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5197, strictPort: false } });
await server.listen();
const URL = server.resolvedUrls.local[0] + '?demo';
const out = process.env.SHOTS;
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: +(process.env.W || 390), height: +(process.env.H || 844) }, deviceScaleFactor: 2, hasTouch: true, isMobile: !process.env.W });
const p = await ctx.newPage();
await p.goto(URL);
await p.waitForFunction(() => !!window.__tap);
await p.evaluate(() => window.__tap.plan('one'));
await p.reload();
await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
await p.evaluate(() => window.__tap.settle());
// a frame-by-frame log of the box: the sheet's height, the box's top corner, whether a sheet is there
await p.evaluate(() => {
  window.__log = [];
  const t0 = performance.now();
  const c = document.querySelector('.dock-card');
  new ResizeObserver(() => {
    const s = document.querySelector('.dock-card > .sheet');
    window.__log.push({ t: Math.round(performance.now() - t0), h: s ? Math.round(s.getBoundingClientRect().height) : 0, r: getComputedStyle(c).borderTopLeftRadius, top: Math.round(c.getBoundingClientRect().top) });
  }).observe(c);
});
const mark = async (m) => {
  const n = await p.evaluate(() => document.querySelector('.plan-bar-sum b, .plan-bar-sum')?.textContent);
  console.log('[' + m + '] bar:', n);
  return p.evaluate((m) => window.__log.push({ m }), m);
};
const bar = await p.evaluate(() => { const r = document.querySelector('.dock-card').getBoundingClientRect(); return { y: r.y }; });
const shot = (n) => p.screenshot({ path: path.join(out, `${n}.png`), clip: { x: 0, y: +(process.env.H || 844) - 380, width: +(process.env.W || 390), height: 380 } });
await mark('tap name');
await p.tap('.plan-bar-sum');
await p.waitForTimeout(700); for (const ms of [1]) await shot(`open-${ms}`);
await p.waitForTimeout(400);
await mark('tap a name');
// the row two down: glides to the band, the wheel comes to rest, the room takes the name, the sheet goes
const row = await p.evaluate(() => { const rows = [...document.querySelectorAll('.name-picker .wheel-row')]; const i = rows.findIndex((r) => r.getAttribute('aria-selected') === 'true'); const r = rows[i + 1].getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
await p.touchscreen.tap(row.x, row.y);
await p.waitForTimeout(1200);
await mark('tap name again');
await p.tap('.plan-bar-sum');
await p.waitForTimeout(800);
await mark('fling the wheel');
{
  // the wheel's rows, a frame at a time (where the track is, which row is drawn as the choice)
  await p.evaluate(() => {
    window.__wl = [];
    const t0 = performance.now();
    const f = () => {
      const t = document.querySelector('.name-picker .wheel-track');
      if (!t) return;
      window.__wl.push({ t: Math.round(performance.now() - t0), y: +(new DOMMatrix(getComputedStyle(t).transform).m42).toFixed(1), near: t.querySelector('.near')?.textContent });
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const w = await p.evaluate(() => { const r = document.querySelector('.name-picker .wheel').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: w.x, y: w.y + 40, id: 1 }] });
  for (let k = 1; k <= 6; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: w.x, y: w.y + 40 - k * 12, id: 1 }] }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(1800);
  const wl = await p.evaluate(() => window.__wl);
  let lastY = null;
  for (const e of wl) { if (e.y !== lastY) console.log('  wheel', e.t, e.y, e.near); lastY = e.y; }
}
await mark('tap name again');
await p.tap('.plan-bar-sum');
await p.waitForTimeout(800);
await mark('pull the handle down');
{
  const g = await p.evaluate(() => { const r = document.querySelector('.name-picker .sheet-grab').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: g.x, y: g.y, id: 1 }] });
  for (let k = 1; k <= 12; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: g.x, y: g.y + k * 14, id: 1 }] }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(700);
}
await mark('tap name again');
await p.tap('.plan-bar-sum');
await p.waitForTimeout(800);
await mark('tap the view');
await p.touchscreen.tap(195, 200);
for (let k = 0; k < 4; k++) { await p.waitForTimeout(60); await shot(`away-${k}`); }
await p.waitForTimeout(600);
const log = await p.evaluate(() => window.__log);
const name = await p.evaluate(() => document.querySelector('.plan-bar-sum')?.textContent);
// print only where something moved; a sheet that grows 100 px or more between two paints is the flash Tai saw
// (2026-12-12: put back to full height a few frames before it was taken away)
const flashes = (log) => log.filter((e, i) => !e.m && i && !log[i - 1].m && e.h - log[i - 1].h >= 100).map((e) => e.t);
let bad = flashes(log);
let last = '';
for (const e of log) {
  if (e.m) { console.log('--', e.m); last = ''; continue; }
  const k = `${e.h}|${e.r}|${e.top}`;
  if (k !== last) console.log(e.t, 'h', e.h, 'r', e.r, 'top', e.top);
  last = k;
}
console.log('bar name now:', name);
if (bad.length) console.log('FLASH at', bad.join(', '), 'ms');
// the price sheet: up when the step opens it, down on a tap on the view, up again from the bar's total
{
  await p.evaluate(() => window.__tap.plan('condo', { tiles: true }));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  await p.evaluate(() => {
    window.__log = [];
    const t0 = performance.now();
    const c = document.querySelector('.dock-card');
    new ResizeObserver(() => {
      const s = document.querySelector('.dock-card > .sheet');
      window.__log.push({ t: Math.round(performance.now() - t0), h: s ? Math.round(s.getBoundingClientRect().height) : 0 });
    }).observe(c);
  });
  const at = await p.evaluate(() => window.__tap.spot('dom:step:3'));
  await p.touchscreen.tap(at.x, at.y);
  await p.waitForTimeout(900);
  await shot('price-open');
  await p.evaluate(() => window.__log.push({ m: 'tap the view' }));
  await p.touchscreen.tap(195, 200);
  await p.waitForTimeout(700);
  await p.evaluate(() => window.__log.push({ m: 'tap the total' }));
  await p.tap('.plan-bar-sum');
  await p.waitForTimeout(900);
  const log = await p.evaluate(() => window.__log);
  console.log('== price');
  if (flashes(log).length) console.log('FLASH at', flashes(log).join(', '), 'ms');
  let last = '';
  for (const e of log) {
    if (e.m) { console.log('--', e.m); last = ''; continue; }
    if (String(e.h) !== last) console.log(e.t, 'h', e.h);
    last = String(e.h);
  }
}
await b.close();
await server.close();
process.exitCode = bad.length ? 1 : 0;
