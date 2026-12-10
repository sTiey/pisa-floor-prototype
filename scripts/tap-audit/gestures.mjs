// Gestures the tap audit (one finger, taps) does not cover, checked with real touches in Edge's phone mode:
//   two fingers, one on an arrow: the view zooms, the room keeps its size (Tai 2026-12-10 found it resized)
//   one finger on an arrow, a door, a picked column: it moves, the view holds still; on the ground: the view turns
// npm run tap-gestures   (exits 1 if any fails)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5198, strictPort: false } });
await server.listen();
const URL = server.resolvedUrls.local[0];
let failed = 0;
const check = (ok, line) => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${line}`);
};
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
async function run(order) {
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const a = (await p.evaluate(() => window.__tap.targets())).find((x) => x.id === 'handle:e0').aim;
  const f = { x: 195, y: 180 }; // empty ground, far from the room
  const read = () => p.evaluate(() => {
    const s = window.floorScene;
    return { dist: s.camera.position.distanceTo(s.controls.target), poly: JSON.stringify(window.__tap.targets().filter((t) => t.id.startsWith('edge:')).map((t) => [Math.round(t.rect.w), Math.round(t.rect.h)])), room: JSON.parse(localStorage.getItem('pisa-floor:v2')).rooms[0].poly };
  });
  const before = await read();
  const cdp = await ctx.newCDPSession(p);
  const t = (pts) => pts.map((q, i) => ({ x: q.x, y: q.y, id: q.id }));
  const A = { ...a, id: 1 }, F = { ...f, id: 2 };
  const first = order === 'arrow first' ? A : F, second = order === 'arrow first' ? F : A;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t([first]) });
  await p.waitForTimeout(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: t([first, second]) });
  // pinch in: both fingers move toward their middle
  const mid = { x: (A.x + F.x) / 2, y: (A.y + F.y) / 2 };
  for (let k = 1; k <= 12; k++) {
    const s = 1 - k * 0.05;
    const mv = (q) => ({ x: mid.x + (q.x - mid.x) * s, y: mid.y + (q.y - mid.y) * s, id: q.id });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: t([mv(first), mv(second)]) });
    await p.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(300);
  const after = await read();
  const zoom = after.dist / before.dist;
  const kept = JSON.stringify(before.room) === JSON.stringify(after.room);
  check(zoom > 1.05 && kept, `two fingers, ${order}: view zoomed x${zoom.toFixed(2)}, room kept ${kept}`);
  await p.close();
}
await run('arrow first');
await run('ground first');
// one finger: an arrow drag moves its edge and the view holds still meanwhile; on the ground it turns the view
for (const what of ['arrow', 'ground']) {
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const a = what === 'arrow' ? (await p.evaluate(() => window.__tap.targets())).find((x) => x.id === 'handle:e0').aim : { x: 195, y: 180 };
  const cam = () => p.evaluate(() => window.floorScene.camera.position.toArray().map((v) => +v.toFixed(3)).join(','));
  const room = () => p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('pisa-floor:v2')).rooms[0].poly));
  const [c0, r0] = [await cam(), await room()];
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
  for (let k = 1; k <= 10; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + k * 3, y: a.y + k * 6, id: 1 }] });
    await p.waitForTimeout(16);
  }
  const c1 = await cam();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(400);
  const r1 = await room();
  if (what === 'arrow') check(r0 !== r1 && c0 === c1, `one finger on an arrow: room changed ${r0 !== r1}, view held ${c0 === c1}`);
  else check(c0 !== c1 && r0 === r1, `one finger on the ground: view turned ${c0 !== c1}, room kept ${r0 === r1}`);
  await p.close();
}
// a door slides along its wall, a picked column moves; the view holds still meanwhile
for (const [plan, pick, id] of [['condo', null, 'opening:o1'], ['things', 'obstacle:c1', 'obstacle:c1']]) {
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate((n) => window.__tap.plan(n), plan);
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  if (pick) {
    const s1 = await p.evaluate((i) => window.__tap.spot(i), pick);
    await p.touchscreen.tap(s1.x, s1.y);
    await p.evaluate(() => window.__tap.settle());
  }
  // a picked column: its own size labels lie over it, but a finger down on it still drags it (onDown)
  const a = pick ? (await p.evaluate(() => window.__tap.targets())).find((t) => t.id === id).aim : await p.evaluate((i) => window.__tap.spot(i), id);
  const cam = () => p.evaluate(() => window.floorScene.camera.position.toArray().map((v) => +v.toFixed(3)).join(','));
  const plan0 = () => p.evaluate(() => localStorage.getItem('pisa-floor:v2'));
  const [c0, s0] = [await cam(), await plan0()];
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
  for (let k = 1; k <= 10; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + k * 4, y: a.y + k * 2, id: 1 }] });
    await p.waitForTimeout(16);
  }
  const c1 = await cam();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(400);
  const moved = s0 !== (await plan0());
  check(moved && c0 === c1, `one finger on ${id}: it moved ${moved}, view held ${c0 === c1}`);
  await p.close();
}
await b.close();
await server.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
