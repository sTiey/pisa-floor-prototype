// The tap audit: on each phone size and situation, what a tap anywhere lands on, and how well each thing on
// screen can be hit. Runs the app (vite) in Edge (playwright-core, the Edge already on this machine), reaches
// each situation with real touch taps, and asks the app's own tap decision through the dev probe (__tap).
//
//   npm run tap-audit                      every situation on every size
//   npm run tap-audit -- --only one,condo --sizes 390x844 --out <dir>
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
const scenarios = only ? SCENARIOS.filter((s) => only.includes(s.id)) : SCENARIOS;
if (!scenarios.length) throw new Error(`no situation called ${only}`);

const match = (pattern, id) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`).test(id);

const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5199, strictPort: false } });
await server.listen();
const url = server.resolvedUrls.local[0];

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
    await page.evaluate(() => window.__tap.settle());
  }
  if (errors.length) throw new Error(`${sc.id}: the page failed: ${errors.join(' / ')}`);
  return page;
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
    return step === 0 ? (s) => s.roomId === m[1] && s.roomCard : step === 1 ? (s) => s.roomId === m[1] && (s.roomCard || s.sheet === 'tile') : (s) => s.sheet === 'price';
  return null;
}

// nothing of an earlier run left to point at images that are gone if this one stops part way
for (const f of ['img', 'results.json', 'report.md', 'verify.json']) await rm(path.join(out, f), { recursive: true, force: true });
await mkdir(path.join(out, 'img'), { recursive: true });
const runs = [];
const checks = [];
/** What it took to reach a situation that a person would notice (a tap that missed on the way). */
const notes = [];
for (const [w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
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
