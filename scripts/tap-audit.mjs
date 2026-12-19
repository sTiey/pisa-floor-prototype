// The tap audit: on each phone size and situation, what a tap anywhere lands on, and how well each thing on
// screen can be hit. Runs the app (vite) in Edge (playwright-core, the Edge already on this machine), reaches
// each situation with real touch taps, and asks the app's own tap decision through the dev probe (__tap).
//
//   npm run tap-audit                      every situation on every size
//   npm run tap-audit -- --only one,condo --sizes 390x844 --out <dir>
//   npm run tap-audit -- --plain          also a screenshot of each screen with no overlay (plain/), to compare
//   npm run tap-audit -- --verify          also tap every 3D target for real (390 wide) and check the app did
//                                          what the probe said it would
//
// Spec: docs/superpowers/specs/2026-12-10-tap-audit-design.md · writes results.json, report.md, img/
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { SCENARIOS, SIGMA_PX, SIZES, STEP_PX } from './tap-audit/scenarios.mjs';
import { writeReport } from './tap-audit/report.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const out = path.resolve(root, opt('out') ?? 'docs/usability/tap-audit');
const only = opt('only')?.split(',');
const sizes = opt('sizes') ? opt('sizes').split(',').map((s) => s.split('x').map(Number)) : SIZES;
const verify = args.includes('--verify');
/** also a screenshot of each screen with no overlay (`plain/`), for comparing before and after a change */
const plain = args.includes('--plain');
/** ms to wait before each plain screenshot, so effects that come after the view is still have come (--plain-wait 3000) */
const plainWait = Number(opt('plain-wait') ?? 0);
const scenarios = only ? SCENARIOS.filter((s) => only.includes(s.id)) : SCENARIOS;
if (!scenarios.length) throw new Error(`no situation called ${only}`);

const match = (pattern, id) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(id);

const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5199, strictPort: false } });
await server.listen();
const url = server.resolvedUrls.local[0] + '?demo';

/** Edge headless; WebGL through SwiftShader if the GPU is not offered. Stops if there is still none. */
async function launch() {
  for (const extra of [[], ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']]) {
    const browser = await chromium.launch({ channel: process.env.TAP_CHANNEL || (process.platform === 'darwin' ? 'chrome' : 'msedge'), headless: true, args: extra });
    const page = await browser.newPage();
    await page.goto(url);
    const gl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
    await page.close();
    if (gl) return browser;
    await browser.close();
  }
  throw new Error('tap audit: Edge offers no WebGL here; the 3D view cannot be measured');
}
const browser = await launch();

/** A situation a tap did not reach (the app did something else): noted, not measured. */
class Unreachable extends Error {}

/** A fresh page on the situation: its plan stored, the app loaded, the steps taken by touch. */
async function open(ctx, sc) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => !!window.__tap, null, { timeout: 30000 });
  await page.evaluate(([n, o]) => window.__tap.plan(n, o), [sc.plan, { tiles: sc.tiles, coach: sc.coach }]);
  await page.reload();
  await page.waitForFunction(() => !!window.__tap && !!document.querySelector('.canvas-host canvas'), null, { timeout: 30000 });
  // the page's own fonts (they set every label's width): stop if they do not come (offline)
  await page.waitForFunction(() => window.__tap.fonts().thai && window.__tap.fonts().latin, null, { timeout: 30000 }).catch(() => {
    throw new Error(`${sc.id}: the web fonts did not load; button sizes would be the stand-in font's`);
  });
  // the 3D marks are up (none while the first-run guide covers the view)
  if (!sc.coach) await page.waitForFunction(() => window.__tap.targets().some((t) => t.layer === '3d'), null, { timeout: 30000 });
  await page.evaluate(() => window.__tap.settle());
  for (const [kind, arg] of sc.steps) {
    if (kind === 'tap') {
      const ts = await page.evaluate(() => window.__tap.targets());
      const t = ts.find((x) => match(arg, x.id));
      if (!t) throw new Error(`${sc.id}: nothing to tap called ${arg} (on screen: ${ts.map((x) => x.id).join(' ')})`);
      // where a tap lands on it (its aim, or the nearest point that works: a person tries again)
      const at = await page.evaluate((id) => window.__tap.spot(id), t.id);
      if (!at) throw new Error(`${sc.id}: no tap lands on ${t.id}`);
      if (!at.atAim) notes.push(`${sc.id}: แตะกลาง ${t.id} ไม่โดน ต้องแตะห่างกลาง ${Math.round(Math.hypot(at.x - t.aim.x, at.y - t.aim.y))} px`);
      const before = await page.evaluate(() => window.__tap.state());
      await page.touchscreen.tap(at.x, at.y);
      // the tap must have done what it is for, else the screen measured is another one
      const want = expected(t.id, before.step);
      if (want) {
        await page.evaluate(() => window.__tap.settle());
        const now = await page.evaluate(() => window.__tap.state());
        if (!want(now)) throw new Unreachable(`${sc.id}: แตะ ${t.id} แล้วแอปไม่ได้ไปที่ตั้งใจ (${JSON.stringify(now)})`);
      }
    } else if (kind === 'camera') await page.evaluate((o) => window.__tap.camera(o), arg);
    else if (kind === 'swipeUp') await swipeUp(page, sc, arg);
    await page.evaluate(() => window.__tap.settle());
  }
  if (errors.length) throw new Error(`${sc.id}: the page failed: ${errors.join(' / ')}`);
  const trapped = await page.evaluate(caught);
  if (trapped.length) throw new Error(`${sc.id}: a full-screen panel is shut in a box, not the screen (2026-12-12, the fine panel 46 px tall on a computer): ${trapped.join(' · ')}`);
  const hidden = await page.evaluate(covered);
  if (hidden.length) throw new Error(`${sc.id}: something shows over a panel that should be on top (2026-12-12, the pattern deck over the fine panel): ${hidden.join(' · ')}`);
  return page;
}

/** A real one-finger swipe up (touch events, as a phone sends them) from the middle of the first element `sel`. */
async function swipeUp(page, sc, sel) {
  const box = await page.locator(sel).first().boundingBox();
  if (!box) throw new Unreachable(`${sc.id}: nothing to swipe up on (${sel})`);
  const cdp = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2;
  let y = box.y + box.height / 2;
  const touch = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await touch('touchStart');
  for (let i = 0; i < 8; i++) {
    y -= 12;
    await touch('touchMove');
    await page.waitForTimeout(16);
  }
  await touch('touchEnd');
  await cdp.detach();
  // the swipe must have opened the fine panel, else what is measured is another screen
  await page.waitForSelector('.cat-panel', { timeout: 3000 }).catch(() => {
    throw new Unreachable(`${sc.id}: a swipe up on ${sel} did not open the fine panel`);
  });
}

/**
 * Runs in the page: a full-screen layer (the catalog's or fine panel's dim, the first-time help) must cover the
 * whole screen. Smaller means a box round it holds it (a transform, filter or containment on an ancestor turns
 * `position: fixed` into "fixed to that box"), and what is in it gets squeezed.
 */
function caught() {
  const out = [];
  for (const el of document.querySelectorAll('.cat, .coach')) {
    const r = el.getBoundingClientRect();
    if (Math.round(r.left) > 0 || Math.round(r.top) > 0 || Math.round(r.right) < innerWidth || Math.round(r.bottom) < innerHeight)
      out.push(`.${[...el.classList].join('.')} is ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)},${Math.round(r.top)} on a ${innerWidth}x${innerHeight} screen`);
  }
  return out;
}

/**
 * Runs in the page: every panel that is meant to be on top (a sheet, the catalog or fine panel, ⋯'s menu) must
 * be what a finger meets all over it. Points on a grid inside each one: any that lands on something outside the
 * panel names it. (A layer number that beats the panel's, as the deck's cards did, shows here, on any size.)
 */
function covered() {
  const out = [];
  for (const panel of document.querySelectorAll('.cat-panel, .sheet, .more-menu')) {
    const r = panel.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || getComputedStyle(panel).visibility === 'hidden') continue;
    const seen = new Set();
    // every 6 px, a few px in from the edge; the rounded corners left out (a point there may truly be outside)
    const corner = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;
    for (let x = r.left + 3; x < r.right - 3; x += 6)
      for (let y = r.top + 3; y < r.bottom - 3; y += 6) {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const nearX = Math.min(x - r.left, r.right - x), nearY = Math.min(y - r.top, r.bottom - y);
        if (nearX < corner && nearY < corner) continue;
        const hit = document.elementFromPoint(x, y);
        if (!hit || panel.contains(hit)) continue;
        const name = `${hit.tagName.toLowerCase()}.${[...hit.classList].join('.')}`;
        if (!seen.has(name)) out.push(`${name} over .${[...panel.classList].join('.')} at ${Math.round(x)},${Math.round(y)}`);
        seen.add(name);
      }
  }
  return out;
}

/** What the app's state must show after a real tap that the probe said lands on `id` (null: not checked). */
function expected(id, step) {
  let m;
  if ((m = /^handle:e(\d+)$/.exec(id))) return (s) => s.edgeSel === Number(m[1]);
  if (/^handle:s/.test(id)) return (s) => s.pad;
  if ((m = /^edge:(\d+)$/.exec(id))) return (s) => s.edgeSel === Number(m[1]);
  if ((m = /^dim:door:(.+)$/.exec(id))) return (s) => s.pad && s.sel?.id === m[1];
  if (/^dim:/.test(id)) return (s) => s.pad;
  if ((m = /^opening:(.+)$/.exec(id))) return (s) => s.sel?.kind === 'opening' && s.sel.id === m[1];
  if ((m = /^obstacle:(.+)$/.exec(id))) return (s) => s.sel?.kind === 'obstacle' && s.sel.id === m[1];
  if (/^stair:/.test(id)) return (s) => s.sheet === 'stairTile';
  if ((m = /^room:(.+)$/.exec(id)))
    // steps by their place in src/ui/steps.ts (plan 0, stair and balcony 1, tile 2, pattern 3, the walls' 4 and 5, price 6): on the pattern step a
    // room tapped is the one whose patterns are up (it was judged as the price step's, from when there were three)
    return step === 0
      ? (s) => s.roomId === m[1] && s.roomCard
      : step === 1
        ? (s) => s.roomId === m[1]
      : step === 2
        ? (s) => s.roomId === m[1] && (s.roomCard || s.sheet === 'tile')
        : step === 3
          ? (s) => s.roomId === m[1] && s.sheet === 'pattern'
          : (s) => s.sheet === 'price';
  return null;
}

// nothing of an earlier run left to point at images that are gone if this one stops part way
for (const f of ['img', 'plain', 'results.json', 'report.md', 'verify.json']) await rm(path.join(out, f), { recursive: true, force: true });
await mkdir(path.join(out, 'img'), { recursive: true });
if (plain) await mkdir(path.join(out, 'plain'), { recursive: true });
const runs = [];
const checks = [];
/** What it took to reach a situation that a person would notice (a tap that missed on the way). */
const notes = [];
for (const [w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: w < 768 });
  for (const sc of scenarios) {
    let page;
    try {
      page = await open(ctx, sc);
    } catch (e) {
      if (!(e instanceof Unreachable)) throw e;
      notes.push(`${e.message} · จอ ${w}x${h} ไม่ได้วัด`);
      console.log(`${sc.id} ${w}x${h}: not reached`);
      continue;
    }
    const result = await page.evaluate(([step, sigmaPx]) => window.__tap.measure({ step, sigmaPx }), [STEP_PX, SIGMA_PX]);
    const state = await page.evaluate(() => window.__tap.state());
    // a door or column picked hides the arrows (the app's way); but no 3D target at all: the view was not measured
    // the plan step with nothing picked shows arrows: none means the 3D view was not measured (a picked door
    // or column hides them, the app's way; a number pad or sheet may cover the whole view on a small phone)
    if (!sc.coach && state.step === 0 && !state.sel && !state.pad && !state.sheet && !result.targets.some((t) => t.id.startsWith('handle:')))
      throw new Error(`${sc.id} ${w}x${h}: the plan step shows no arrows; the 3D view was not measured`);
    const img = `img/${sc.id}@${w}.png`;
    // the screen as a person sees it (no overlay), to compare runs before and after a change: --plain
    if (plain) {
      if (plainWait) await page.waitForTimeout(plainWait);
      await page.screenshot({ path: path.join(out, 'plain', `${sc.id}@${w}.png`) });
    }
    await page.evaluate(() => window.__tap.overlay(true));
    await page.screenshot({ path: path.join(out, img) });
    console.log(`${sc.id} ${w}x${h}: ${result.targets.length} targets, ${result.ms} ms`);
    delete result.ms; // run to run it differs; the rest must not
    runs.push({ scenario: sc.id, title: sc.title, size: `${w}x${h}`, next: sc.next, state, img, result });
    await page.close();

    // check the probe against real taps: every 3D target, tapped at its aim on a fresh page (390 wide); what
    // the browser did with the touch (Chromium may pull it to a button: compared with the pulled map) and
    // what the app then did
    if (verify && w === 390 && !sc.coach)
      for (const t of result.targets.filter((x) => x.layer === '3d')) {
        const said = t.pulled.atAim;
        const p = await open(ctx, sc).catch((e) => (e instanceof Unreachable ? null : Promise.reject(e)));
        if (!p) {
          checks.push({ scenario: sc.id, target: t.id, exact: t.atAim, said, went: 'not reached', ok: false, checked: 'touch', got: null });
          continue;
        }
        // read and tapped where the map reads its cells: a fixed part of a pixel off
        const off = await p.evaluate(() => window.__tap.OFFSET);
        const [x, y] = [t.aim.x + off.x, t.aim.y + off.y];
        await p.evaluate(() => window.__tap.targets());
        await p.touchscreen.tap(x, y);
        const went = await p.evaluate(() => window.__tap.lastDown());
        await p.evaluate(() => window.__tap.settle());
        const got = await p.evaluate(() => window.__tap.state());
        const page3d = !/^(dom|disabled|dead):/.test(said);
        const want = page3d ? expected(said, state.step) : null;
        const ok = page3d ? went === 'view' && (!want || want(got)) : went === said;
        checks.push({ scenario: sc.id, target: t.id, exact: t.atAim, said, went, ok, checked: page3d ? (want ? 'state' : 'touch only') : 'touch', got });
        if (!ok) console.log(`  VERIFY FAIL ${sc.id} ${t.id}: probe said ${said}, the touch went to ${went}, app state ${JSON.stringify(got)}`);
        await p.close();
      }
  }
  await ctx.close();
}
await browser.close();
await server.close();

const meta = {
  date: new Date().toISOString().slice(0, 10),
  sigmaPx: SIGMA_PX,
  stepPx: STEP_PX,
  sizes: sizes.map(([w, h]) => `${w}x${h}`),
  browser: 'Microsoft Edge headless (playwright-core), hasTouch, isMobile, deviceScaleFactor 1',
  fonts: 'Inter + Noto Sans Thai from Google Fonts, loaded before every measure',
};
await writeFile(path.join(out, 'results.json'), `${JSON.stringify({ meta, notes, runs }, null, 1)}\n`);
if (verify) {
  await writeFile(path.join(out, 'verify.json'), `${JSON.stringify(checks, null, 1)}\n`);
  const bad = checks.filter((c) => !c.ok);
  console.log(`verify: ${checks.length - bad.length}/${checks.length} real taps did what the probe said`);
}
await writeReport(out, { meta, notes, runs, checks: verify ? checks : null });
console.log(`written: ${path.relative(root, out)}`);
