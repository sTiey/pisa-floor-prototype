// The next button's answer to a finger (Tai 2026-12-12), a picture at each moment and its size each frame:
// SHOTS=<folder> node scripts/tap-audit/press-shots.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5198, strictPort: false } });
await server.listen();
const URL = server.resolvedUrls.local[0] + '?demo';
const out = process.env.SHOTS;
const b = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
await p.goto(URL);
await p.waitForFunction(() => !!window.__tap);
await p.evaluate(() => window.__tap.plan('one'));
await p.reload();
await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
await p.evaluate(() => window.__tap.settle());
const r = await p.evaluate(() => { const r = document.querySelector('.plan-bar .primary.next').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const clip = { x: r.x - 12, y: r.y - 12, width: r.w + 24, height: r.h + 24 };
await p.evaluate(() => {
  window.__s = [];
  const f = () => {
    const el = document.querySelector('.plan-bar .primary.next');
    if (el) window.__s.push({ t: Math.round(performance.now()), s: +new DOMMatrix(getComputedStyle(el).transform).a.toFixed(3), x: +new DOMMatrix(getComputedStyle(el.querySelector('svg')).transform).e.toFixed(1), c: el.className });
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
await p.screenshot({ path: path.join(out, 'press-0-rest.png'), clip });
const cdp = await ctx.newCDPSession(p);
const at = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...at, id: 1 }] });
await p.waitForTimeout(150);
await p.screenshot({ path: path.join(out, 'press-1-held.png'), clip });
// a tenth of the speed from the finger's lift on, so each picture is where it says (a screenshot takes ~100 ms)
await cdp.send('Animation.enable');
await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.1 });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
// the bar from one step to the next: its content out to the left, the new in from the right (Tai 2026-12-12)
const bar = await p.evaluate(() => { const r = document.querySelector('.dock-card').getBoundingClientRect(); return { x: r.x - 10, y: r.y - 10, width: r.width + 20, height: r.height + 20 }; });
let past = 0;
for (const ms of [40, 80, 120, 160, 220, 300, 400]) {
  await p.waitForTimeout((ms - past) * 10);
  past = ms;
  await p.screenshot({ path: path.join(out, `swap-${String(ms).padStart(3, '0')}.png`), clip: bar });
}
await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
console.log('bars now:', await p.evaluate(() => document.querySelectorAll('.plan-bar').length));
await p.waitForTimeout(500);
console.log('bars after:', await p.evaluate(() => document.querySelectorAll('.plan-bar').length));
// back: the other way
await p.tap('.plan-back');
await p.waitForTimeout(40);
console.log('back:', await p.evaluate(() => [...document.querySelectorAll('.bar-slot')].map((x) => x.className).join(' | ')));
await p.waitForTimeout(600);
console.log('back after:', await p.evaluate(() => [...document.querySelectorAll('.bar-slot')].map((x) => x.className).join(' | ')), await p.evaluate(() => document.querySelector('.step-pill')?.textContent));
const s = await p.evaluate(() => window.__s);
console.log('step now:', await p.evaluate(() => document.querySelector('.step-pill')?.textContent));
let last = '';
for (const e of s) { const k = `${e.s}|${e.x}|${e.c}`; if (k !== last) console.log(e.t - s[0].t, 'scale', e.s, 'arrow', e.x, e.c); last = k; }
await b.close();
await server.close();
