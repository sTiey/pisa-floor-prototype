// The name sheet on the real iPhone (Tai 2026-12-12: it jerked going down): open it, choose a name, and time every
// frame from the tap until the sheet is gone. Needs `safaridriver -p 4723` and the dev server on the LAN.
// node scripts/tap-audit/phone-sheet.mjs [udid] [url]
const UDID = process.argv[2] || '00008101-000371C926F8001E';
const URL = process.argv[3] || 'http://192.168.1.40:5190/';
const WD = 'http://127.0.0.1:4723';
const call = async (method, path, body) => {
  const r = await fetch(WD + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (j.value?.error) throw new Error(`${path}: ${j.value.error} ${j.value.message}`);
  return j.value;
};
const { sessionId: id } = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'Safari', platformName: 'iOS', 'safari:deviceUDID': UDID } } });
const S = `/session/${id}`;
const js = (script, args = []) => call('POST', `${S}/execute/async`, { script: `const done = arguments[arguments.length - 1]; (async () => { ${script} })().then(done, (e) => done({ err: String(e) }));`, args });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tapEl = async (css) => {
  const el = await call('POST', `${S}/element`, { using: 'css selector', value: css });
  await call('POST', `${S}/element/${Object.values(el)[0]}/click`, {});
};
const tapAt = (x, y) =>
  call('POST', `${S}/actions`, { actions: [{ type: 'pointer', id: 'f', parameters: { pointerType: 'touch' }, actions: [{ type: 'pointerMove', x: Math.round(x), y: Math.round(y) }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }] }] });
try {
  await call('POST', `${S}/timeouts`, { script: 30000 });
  await call('POST', `${S}/url`, { url: URL });
  await js(`for (let i = 0; i < 100 && !window.__tap; i++) await new Promise((r) => setTimeout(r, 100)); window.__tap.plan('one');`);
  await call('POST', `${S}/url`, { url: URL });
  await js(`for (let i = 0; i < 150 && !(window.__tap && window.__tap.targets().some((t) => t.layer === '3d')); i++) await new Promise((r) => setTimeout(r, 100)); await window.__tap.settle();`);
  await sleep(1500);
  // Safari's WebDriver delivers a touch's start but not its end here (iOS 26): the bar's name opened by a click and
  // a name chosen with the wheel's arrow key, the same path a finger takes from there (wheel glides, name, sheet down)
  for (let round = 0; round < 4; round++) {
    await js(`document.querySelector('.plan-bar-sum').click();`);
    await sleep(900);
    const r0 = await js(`window.__f = []; let last = performance.now(); const t0 = last; window.__fon = true;
      const f = (now) => { const s = document.querySelector('.dock-card > .sheet'); window.__f.push({ t: Math.round(now - t0), dt: +(now - last).toFixed(1), h: s ? Math.round(s.getBoundingClientRect().height) : 0 }); last = now; if (window.__fon) requestAnimationFrame(f); };
      requestAnimationFrame(f);
      const w = document.querySelector('.name-picker .wheel'); if (!w) throw new Error('no wheel');
      w.dispatchEvent(new KeyboardEvent('keydown', { key: '${round % 2 ? 'ArrowUp' : 'ArrowDown'}', bubbles: true }));`);
    await sleep(2200);
    if (r0?.err) console.log(r0.err);
    const f = await js(`window.__fon = false; return window.__f;`);
    const name = await js(`return document.querySelector('.plan-bar-sum b')?.textContent;`);
    const long = f.filter((x) => x.dt > 20);
    console.log(`round ${round}: ${f.length} frames, name now ${name}`);
    console.log('  long frames (>20 ms):', long.map((x) => `${x.t}ms dt ${x.dt} h ${x.h}`).join(' | ') || 'none');
    const slide = f.filter((x, i) => i && (x.h < f[i - 1].h || (f[i - 1].h > 0 && x.h === 0)));
    if (slide.length) console.log('  going down (dt/h):', slide.map((x) => `${x.dt}/${x.h}`).join(' '));
  }
} finally {
  await call('DELETE', S).catch(() => {});
}
