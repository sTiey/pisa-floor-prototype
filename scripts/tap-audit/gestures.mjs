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
const b = await chromium.launch({ channel: process.env.TAP_CHANNEL || (process.platform === 'darwin' ? 'chrome' : 'msedge'), headless: true });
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
// an edge's joystick (Tai 2026-12-10): a finger down on the arrow brings it up at once and drives it; pushed to a
// side and let go, the tool there is done (the door); back to the middle first, nothing is; it lies on the
// floor (a patch in perspective, its arrow along or across the patch)
for (const how of ['to the door', 'there and back', 'slanted 50°']) {
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const a = (await p.evaluate(() => window.__tap.targets())).find((x) => x.id === 'handle:e0').aim;
  const plan0 = () => p.evaluate(() => JSON.parse(localStorage.getItem('pisa-floor:v2')));
  const s0 = await plan0();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
  await p.waitForTimeout(120);
  const lay = await p.evaluate(() => {
    const c = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    const k = document.querySelector('.edge-grip');
    const door = [...document.querySelectorAll('.edge-tool')].find((b) => b.title === 'ประตู');
    return k && door ? { knob: c(k), door: c(door.querySelector('.edge-tool-icon')), turn: k.style.transform.match(/rotate\(([-\d.]+)deg\)/)?.[1], plane: getComputedStyle(document.querySelector('.edge-grip-plane')).transform } : null;
  });
  if (!lay) {
    check(false, `joystick ${how}: no joystick under the finger`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.close();
    continue;
  }
  const L = Math.hypot(lay.door.x - lay.knob.x, lay.door.y - lay.knob.y);
  let u = { x: (lay.door.x - lay.knob.x) / L, y: (lay.door.y - lay.knob.y) / L };
  // 50 degrees off the way out, toward the door: a drag of the edge, not a pick (Tai 2026-12-10: the sides came too easily)
  if (how === 'slanted 50°') {
    const c = Math.cos((50 * Math.PI) / 180), sn = Math.sin((50 * Math.PI) / 180);
    u = { x: -u.y * c + u.x * sn, y: u.x * c + u.y * sn };
  }
  const path = how === 'there and back' ? [6, 12, 20, 30, 40, 50, 60, 40, 20, 5, 0] : [6, 12, 20, 30, 40, 50, 60];
  for (const k of path) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + u.x * k, y: a.y + u.y * k, id: 1 }] });
    await p.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(400);
  const s1 = await plan0();
  const doors = s1.openings.length - s0.openings.length;
  const kept = JSON.stringify(s0.rooms[0].poly) === JSON.stringify(s1.rooms[0].poly);
  const flat = (lay.turn === '0' || lay.turn === '90') && lay.plane.startsWith('matrix3d');
  if (how === 'to the door') check(doors === 1 && kept && flat, `joystick to the side: a door added ${doors === 1}, room kept ${kept}, on the floor ${flat}`);
  else if (how === 'there and back') check(doors === 0 && kept, `joystick to the side and back: nothing done ${doors === 0 && kept}`);
  else check(doors === 0 && !kept, `joystick slanted 50° off the way out: the edge moved ${!kept}, no door ${doors === 0}`);
  await p.close();
}
// the joystick's capsules only from above (Tai 2026-12-10): tilted 45 degrees they are gone and take no finger;
// straight down they are clear
{
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const a = (await p.evaluate(() => window.__tap.targets())).find((x) => x.id === 'handle:e0').aim;
  await p.touchscreen.tap(a.x, a.y);
  await p.waitForTimeout(1200);
  const tiltTo = (deg) =>
    p.evaluate((d) => {
      const s = window.floorScene, t = s.controls.target, r = s.camera.position.distanceTo(t), k = (d * Math.PI) / 180;
      const yaw = Math.atan2(s.camera.position.x - t.x, s.camera.position.z - t.z);
      s.camera.position.set(t.x + r * Math.sin(k) * Math.sin(yaw), t.y + r * Math.cos(k), t.z + r * Math.sin(k) * Math.cos(yaw));
      s.controls.update();
    }, deg);
  const seen = () =>
    p.evaluate(() => {
      const b = document.querySelector('.edge-tool');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { o: +getComputedStyle(b).opacity, takes: !!hit && b.contains(hit) };
    });
  await tiltTo(45);
  await p.waitForTimeout(400);
  const tilted = await seen();
  await tiltTo(2);
  await p.waitForTimeout(400);
  const top = await seen();
  check(!!tilted && tilted.o < 0.05 && !tilted.takes && !!top && top.o > 0.95 && top.takes, `joystick capsules: tilted 45° gone ${tilted?.o}, untappable ${!tilted?.takes}; from above clear ${top?.o}, tappable ${top?.takes}`);
  await p.close();
}
await b.close();
await server.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
