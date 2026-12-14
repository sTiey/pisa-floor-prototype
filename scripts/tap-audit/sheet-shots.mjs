// Close-ups of a sheet's corners on the bar while held down (Tai 2026-12-12: a layer showed round the capsule's corners).
// SHOTS=<folder> node scripts/tap-audit/sheet-shots.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5196, strictPort: false } });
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
const bar = await p.evaluate(() => { const r = document.querySelector('.plan-bar').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const corners = async (name) => {
  for (const [side, x] of [['l', bar.x - 14], ['r', bar.x + bar.w - 46]])
    await p.screenshot({ path: path.join(out, `${name}-${side}.png`), clip: { x, y: bar.y - 30, width: 60, height: bar.h + 44 } });
};
await corners('0-closed');
await p.tap('.plan-bar-sum');
await p.waitForSelector('.name-picker .sheet-grab');
await p.waitForTimeout(500);
await corners('1-open');
const g = await p.evaluate(() => { const r = document.querySelector('.name-picker .sheet-grab').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
const cdp = await ctx.newCDPSession(p);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: g.x, y: g.y, id: 1 }] });
let k = 0;
for (const dy of [40, 120, 200, 260, 320]) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: g.x, y: g.y + dy, id: 1 }] });
  await p.waitForTimeout(80);
  await corners(`2-held-${dy}`);
}
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await b.close();
await server.close();
