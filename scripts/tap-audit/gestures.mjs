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
const URL = server.resolvedUrls.local[0] + '?demo';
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
// an edge dragged past what can be done: the joystick and the room in the way go red while the finger is still down,
// and the room stops at its narrowest (Tai 2026-12-12: nothing said it could not until the finger let go)
{
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const a = (await p.evaluate(() => window.__tap.targets())).find((x) => x.id === 'handle:e0').aim;
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
  // the front edge pulled in (up the screen) far past the back wall
  for (let k = 1; k <= 24; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x, y: a.y - k * 14, id: 1 }] });
    await p.waitForTimeout(16);
  }
  await p.waitForTimeout(150);
  const red = await p.evaluate(() => !!document.querySelector('.edge-grip-layer.over'));
  if (process.env.TAP_SHOTS) await p.screenshot({ path: path.join(process.env.TAP_SHOTS, 'over.png') });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(400);
  const poly = await p.evaluate(() => JSON.parse(localStorage.getItem('pisa-floor:v2')).rooms[0].poly);
  const ys = poly.map((q) => q.y), deep = Math.max(...ys) - Math.min(...ys);
  const gone = await p.evaluate(() => !document.querySelector('.edge-grip-layer.over'));
  check(red && deep === 300 && gone, `an edge dragged past what can be done: red while down ${red}, stopped at its narrowest ${deep} mm, red gone on letting go ${gone}`);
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
// side and let go, the tool there is done (split the edge: doors went to the extras step, Tai 2026-12-10); back to the middle first, nothing is; it lies on the
// floor (a patch in perspective, its arrow along or across the patch)
for (const how of ['to the side', 'there and back', 'slanted 50°']) {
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
    const door = [...document.querySelectorAll('.edge-tool')].find((b) => b.title === 'แบ่งขอบ');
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
  // the side tool splits the edge (more corners, the same floor); a drag changes the floor
  const area = (P) => Math.abs(P.reduce((t, q, i) => t + q.x * P[(i + 1) % P.length].y - P[(i + 1) % P.length].x * q.y, 0)) / 2;
  const doors = s1.rooms[0].poly.length - s0.rooms[0].poly.length > 0 ? 1 : 0;
  const kept = Math.abs(area(s0.rooms[0].poly) - area(s1.rooms[0].poly)) < 1;
  const flat = (lay.turn === '0' || lay.turn === '90') && lay.plane.startsWith('matrix3d');
  if (how === 'to the side') check(doors === 1 && kept && flat, `joystick to the side: the edge split ${doors === 1}, room kept ${kept}, on the floor ${flat}`);
  else if (how === 'there and back') check(doors === 0 && kept, `joystick to the side and back: nothing done ${doors === 0 && kept}`);
  else check(doors === 0 && !kept, `joystick slanted 50° off the way out: the edge moved ${!kept}, not split ${doors === 0}`);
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
// two fingers twisting turn the view, the floor under the fingers turning with them (Tai 2026-12-10); a plain
// pinch does not turn it
for (const how of ['twist', 'twist and pinch', 'pinch']) {
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const c = { x: 195, y: 470 }, R = 90;
  const yaw = () => p.evaluate(() => { const s = window.floorScene, t = s.controls.target; return Math.atan2(s.camera.position.x - t.x, s.camera.position.z - t.z); });
  // the floor point under the first finger, to see where it ends up on screen
  const under = await p.evaluate(({ x, y }) => {
    const s = window.floorScene, r = s.renderer.domElement.getBoundingClientRect();
    s.raycaster.setFromCamera({ x: ((x - r.left) / r.width) * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 }, s.camera);
    const { origin: o, direction: d } = s.raycaster.ray;
    if (d.y >= 0) return null;
    const t = -o.y / d.y;
    return [o.x + d.x * t, 0, o.z + d.z * t];
  }, { x: c.x - R, y: c.y });
  const y0 = await yaw();
  const cdp = await ctx.newCDPSession(p);
  const pts = (a, r) => [{ x: c.x - r * Math.cos(a), y: c.y - r * Math.sin(a), id: 1 }, { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a), id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts(0, R)[0]] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(0, R) });
  const N = 20, turn = (40 * Math.PI) / 180;
  for (let k = 1; k <= N; k++) {
    // a pinch wobbles a few degrees; a twist turns 40
    const tw = how !== 'pinch';
    const a = tw ? (turn * k) / N : Math.sin(k) * 0.05;
    const r = how === 'twist' ? R : R * (1 - k * 0.02);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(a, r) });
    await p.waitForTimeout(16);
  }
  const end = pts(how !== 'pinch' ? turn : Math.sin(N) * 0.05, how === 'twist' ? R : R * (1 - N * 0.02))[0];
  const seen = under && (await p.evaluate((w) => {
    const s = window.floorScene, r = s.renderer.domElement.getBoundingClientRect();
    const v = new s.camera.position.constructor(...w).project(s.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }, under));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(300);
  const dy = (((await yaw()) - y0 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  // the point the view turns round stays on the floor (zooming toward the fingers moves it)
  const ty = await p.evaluate(() => window.floorScene.controls.target.y);
  const deg = (dy * 180) / Math.PI;
  if (how !== 'pinch') {
    // the floor under the finger stays under it (Tai 2026-12-10: "it does not stick to the fingers")
    const off = seen ? Math.hypot(seen.x - end.x, seen.y - end.y) : 999;
    check(Math.abs(deg) > 30 && off < 24 && Math.abs(ty) < 0.02, `two fingers ${how === 'twist' ? 'twisting' : 'twisting and pinching'} 40°: view turned ${deg.toFixed(1)}°, floor under the finger ${off.toFixed(0)} px from it, turning point ${(ty * 100).toFixed(1)} cm off the floor`);
  } else check(Math.abs(deg) < 1, `two fingers pinching (wobbling ±3°): view turned ${deg.toFixed(1)}°`);
  await p.close();
}
// one finger turning the view turns it round the controls' own point, not the floor under the finger: that point
// holds still in the world (Tai 2026-12-10 on the iPhone: turning round the finger was hard to use)
{
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const a = { x: 110, y: 560 };
  const hit = await p.evaluate(({ x, y }) => {
    const s = window.floorScene, r = s.renderer.domElement.getBoundingClientRect();
    s.raycaster.setFromCamera({ x: ((x - r.left) / r.width) * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 }, s.camera);
    const { origin: o, direction: d } = s.raycaster.ray;
    const t = -o.y / d.y;
    return [o.x + d.x * t, 0, o.z + d.z * t];
  }, a);
  const where = () => p.evaluate((w) => {
    const s = window.floorScene, r = s.renderer.domElement.getBoundingClientRect();
    const v = new s.camera.position.constructor(...w).project(s.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, yaw: Math.atan2(s.camera.position.x - s.controls.target.x, s.camera.position.z - s.controls.target.z), target: s.controls.target.toArray() };
  }, hit);
  const w0 = await where();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
  for (let k = 1; k <= 12; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + k * 10, y: a.y - k * 3, id: 1 }] });
    await p.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(300);
  const w1 = await where();
  const turned = Math.abs(((w1.yaw - w0.yaw) * 180) / Math.PI);
  const moved = Math.hypot(...w1.target.map((v, i) => v - w0.target[i]));
  check(turned > 20 && moved < 0.001, `one finger turning the view: turned ${turned.toFixed(0)}°, the point it turns round moved ${(moved * 1000).toFixed(1)} mm`);
  await p.close();
}
// from straight above, one finger pushing the view up and down does not flip it half round over the top
// (Tai 2026-12-10 on the iPad: "the camera flips back and forth")
{
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  await p.evaluate(() => {
    const s = window.floorScene, t = s.controls.target, r = s.camera.position.distanceTo(t), k = (1.5 * Math.PI) / 180;
    s.camera.position.set(t.x, t.y + r * Math.cos(k), t.z + r * Math.sin(k));
    s.controls.update();
  });
  const yaw = () => p.evaluate(() => { const s = window.floorScene, t = s.controls.target; return Math.atan2(s.camera.position.x - t.x, s.camera.position.z - t.z); });
  const y0 = await yaw();
  let worst = 0;
  const cdp = await ctx.newCDPSession(p);
  const a = { x: 150, y: 420 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }] });
  // down (toward straight down and past it), then back up, a little sideways wobble
  for (const k of [4, 8, 12, 16, 20, 24, 28, 24, 18, 10, 4, 0, 6, 14, 22, 30]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (k % 3), y: a.y + k * 2, id: 1 }] });
    await p.waitForTimeout(16);
    const d = Math.abs(((((await yaw()) - y0) * 180) / Math.PI + 540) % 360 - 180);
    worst = Math.max(worst, d);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  check(worst < 15, `one finger up and down from straight above: the view swung round at most ${worst.toFixed(1)}° (no flip)`);
  await p.close();
}
// a sheet's handle (Tai 2026-12-12: "stuck to the finger, quick and smooth, with give and stretch"): the sheet moves
// with the finger from the first pixel, stretches (ever less) when pulled up, springs back when let go short, and a
// flick down puts it away
{
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('one'));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const arrows = () => p.evaluate(() => window.__tap.targets().filter((t) => t.id.startsWith('handle:')).map((t) => `${Math.round(t.aim.x)},${Math.round(t.aim.y)}`).sort().join(' '));
  const before = await arrows();
  if (process.env.TAP_SHOTS) await p.screenshot({ path: path.join(process.env.TAP_SHOTS, 'sheet-0-closed.png') });
  await p.tap('.plan-bar-sum');
  await p.waitForSelector('.name-picker .sheet-grab');
  await p.waitForTimeout(300);
  await p.evaluate(() => window.__tap.settle());
  // the view does not shrink for the name wheel (Tai 2026-12-12)
  const kept = (await arrows()) === before;
  if (process.env.TAP_SHOTS) await p.screenshot({ path: path.join(process.env.TAP_SHOTS, 'sheet-1-open.png') });
  const g = await p.evaluate(() => { const r = document.querySelector('.name-picker .sheet-grab').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const box = () => p.evaluate(() => { const e = document.querySelector('.name-picker'); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, h: r.height }; });
  const b0 = await box();
  const cdp = await ctx.newCDPSession(p);
  const drag = async (dys, ms = 16) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: g.x, y: g.y, id: 1 }] });
    for (const dy of dys) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: g.x, y: g.y + dy, id: 1 }] });
      await p.waitForTimeout(ms);
    }
  };
  const up = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  // down slowly 3 px, then 40: the sheet is right under the finger
  await drag([3]);
  const first = (await box()).top - b0.top;
  await drag([10, 20, 30, 40].map((d) => d), 40);
  const held = (await box()).top - b0.top;
  if (process.env.TAP_SHOTS) await p.screenshot({ path: path.join(process.env.TAP_SHOTS, 'sheet-2-down.png') });
  await up();
  await p.waitForTimeout(700);
  const back = (await box()).top - b0.top;
  // up 200 px: it stretches, by less than the finger
  await drag([-50, -100, -150, -200], 30);
  const stretched = b0.top - (await box()).top;
  if (process.env.TAP_SHOTS) await p.screenshot({ path: path.join(process.env.TAP_SHOTS, 'sheet-4-up.png') });
  await up();
  await p.waitForTimeout(700);
  const back2 = (await box())?.top - b0.top;
  // held far down, the finger still on the screen: what shows is the sheet sinking behind the bar, the bar a capsule
  await drag([60, 120, 180, 230], 40);
  if (process.env.TAP_SHOTS) await p.screenshot({ path: path.join(process.env.TAP_SHOTS, 'sheet-3-deep.png') });
  await up();
  await p.waitForTimeout(900);
  if (!(await box())) {
    await p.tap('.plan-bar-sum');
    await p.waitForSelector('.name-picker .sheet-grab');
    await p.waitForTimeout(400);
  }
  // a flick down: 50 px in ~50 ms
  await drag([10, 25, 50], 16);
  await up();
  await p.waitForTimeout(900);
  const closed = !(await box());
  check(kept, `the name wheel opened: the view kept its framing ${kept}`);
  check(Math.abs(first - 3) < 1.5 && Math.abs(held - 40) < 1.5 && Math.abs(back) < 1 && stretched > 20 && stretched < 120 && Math.abs(back2) < 1 && closed,
    `a sheet's handle: first move ${first.toFixed(1)} px of 3, held ${held.toFixed(1)} of 40, back ${back.toFixed(1)}; pulled up 200 stretched ${stretched.toFixed(0)}, back ${back2.toFixed(1)}; a flick down put it away ${closed}`);
  await p.close();
}

// the price sheet (one that grows): pulled up past its height it goes tall, and on the way there no frame jumps
// (stretched to an exact height, never to all that is in it)
{
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForFunction(() => !!window.__tap);
  await p.evaluate(() => window.__tap.plan('condo', { tiles: true }));
  await p.reload();
  await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
  await p.evaluate(() => window.__tap.settle());
  const at = await p.evaluate(() => window.__tap.spot('dom:step:3'));
  await p.touchscreen.tap(at.x, at.y);
  // the step opens it
  await p.waitForSelector('.sheet.shop .sheet-grab');
  await p.waitForTimeout(400);
  const g = await p.evaluate(() => { const r = document.querySelector('.sheet.shop .sheet-grab').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const h = () => p.evaluate(() => document.querySelector('.sheet.shop')?.getBoundingClientRect().height ?? 0);
  const h0 = await h();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: g.x, y: g.y, id: 1 }] });
  const seen = [h0];
  for (let k = 1; k <= 10; k++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: g.x, y: g.y - k * 12, id: 1 }] });
    await p.waitForTimeout(30);
    seen.push(await h());
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  for (let k = 0; k < 30; k++) {
    await p.waitForTimeout(16);
    seen.push(await h());
  }
  const tall = await p.evaluate(() => document.querySelector('.sheet.shop')?.classList.contains('tall'));
  // tall: as tall as what is in it allows (when all of it shows already, the stretch springs back to where it was)
  let jump = 0;
  for (let k = 1; k < seen.length; k++) jump = Math.max(jump, Math.abs(seen[k] - seen[k - 1]));
  const most = Math.max(...seen);
  check(tall && jump < 40 && most > h0 + 20 && seen.at(-1) >= h0 - 1, `the price sheet pulled up: tall ${tall}, ${h0.toFixed(0)} → stretched to ${most.toFixed(0)} → ${seen.at(-1).toFixed(0)} px, biggest step in a frame ${jump.toFixed(0)} px`);
  await p.close();
}

await b.close();
await server.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
