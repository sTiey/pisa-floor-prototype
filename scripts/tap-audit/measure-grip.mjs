// One-off: the joystick's spacing on screen (arrowheads to capsules, capsules to the undo row and the screen's sides).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5197, strictPort: false } });
await server.listen();
const URL = server.resolvedUrls.local[0] + '?demo';
const b = await chromium.launch({ channel: process.platform === 'darwin' ? 'chrome' : 'msedge', headless: true });
const out = process.env.SHOTS;
for (const [w, h] of [[360, 780], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  for (const [plan, edge] of [['one', 'e0'], ['one', 'e1'], ['one', 'e2'], ['one', 'e3'], ['condo', 'e0'], ['condo', 'e3'], ['tall', 'e0']]) {
    const p = await ctx.newPage();
    await p.goto(URL);
    await p.waitForFunction(() => !!window.__tap);
    await p.evaluate((n) => window.__tap.plan(n === 'tall' ? 'one' : n), plan);
    // a long room (3 x 14 m): the view's height decides its zoom, so the space below is what is tight
    if (plan === 'tall')
      await p.evaluate(() => {
        const v = JSON.parse(localStorage.getItem('pisa-floor:v2'));
        const r = v.rooms[0], xs = r.poly.map((q) => q.x), ys = r.poly.map((q) => q.y);
        const x0 = Math.min(...xs), y0 = Math.min(...ys);
        r.poly = [{ x: x0, y: y0 }, { x: x0 + 3000, y: y0 }, { x: x0 + 3000, y: y0 + 14000 }, { x: x0, y: y0 + 14000 }];
        localStorage.setItem('pisa-floor:v2', JSON.stringify(v));
      });
    await p.reload();
    await p.waitForFunction(() => !!window.__tap && window.__tap.targets().some((t) => t.layer === '3d'));
    await p.evaluate(() => window.__tap.settle());
    // something to undo first, so the undo row is up: nudge the edge out and back is two steps; a tap on the arrow is enough to pick it
    const a = (await p.evaluate(() => window.__tap.targets())).find((x) => x.id === `handle:${edge}`)?.aim;
    if (!a) { console.log(w, plan, edge, 'no arrow'); await p.close(); continue; }
    await p.touchscreen.tap(a.x, a.y);
    await p.waitForTimeout(900);
    const m = await p.evaluate(() => {
      const r = (el) => el && el.getBoundingClientRect();
      const svg = r(document.querySelector('.edge-grip-body svg path'));
      const tools = [...document.querySelectorAll('.edge-tool')].map((e) => ({ t: e.title, r: r(e) }));
      const undo = r(document.querySelector('.undo-row'));
      const bar = r(document.querySelector('.plan-bar'));
      const wall = null;
      return { svg, tools, undo, bar, W: innerWidth };
    });
    const gap = (A, B) => Math.max(B.left - A.right, A.left - B.right, B.top - A.bottom, A.top - B.bottom);
    const lines = m.tools.map((t) => `${t.t}: to arrow ${gap(m.svg, t.r).toFixed(0)} px, to undo ${m.undo ? gap(t.r, m.undo).toFixed(0) : '-'}, to bar ${gap(t.r, m.bar).toFixed(0)}, sides ${t.r.left.toFixed(0)}/${(m.W - t.r.right).toFixed(0)}`);
    console.log(`${w} ${plan} ${edge}: arrow to undo ${m.undo ? gap(m.svg, m.undo).toFixed(0) : '-'} | ${lines.join(' | ')}`);
    if (out) await p.screenshot({ path: path.join(out, `grip-${w}-${plan}-${edge}.png`) });
    await p.close();
  }
  await ctx.close();
}
await b.close();
await server.close();
