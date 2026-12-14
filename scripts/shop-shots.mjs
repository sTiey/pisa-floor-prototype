// The shop's tile pictures (Tai 2026-12-10): each demo tile's close-up, shot the way the quote's detail pictures
// are, saved to public/shop/<id>.jpg. Run after the catalogue or the close-up's look changes: npm run shop-shots
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public/shop');
const server = await createServer({ root, logLevel: 'error', server: { host: '127.0.0.1', port: 5198, strictPort: false } });
await server.listen();
const url = server.resolvedUrls.local[0] + '?demo';
const browser = await chromium.launch({ channel: process.env.TAP_CHANNEL || (process.platform === 'darwin' ? 'chrome' : 'msedge'), headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
  // upright 4:5 at twice the pixels: cut 640 x 800 and kept 600 wide (a card is ~164 px wide on a phone, 3x)
  const page = await browser.newPage({ viewport: { width: 640, height: 800 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.error('page:', String(e)));
  await page.goto(url);
  await page.waitForFunction(() => !!window.__shop && !!document.querySelector('.canvas-host canvas'), null, { timeout: 60000 });
  // the first round sets every tile's pictures loading (photos, drawn faces); the second is shot with them in
  await page.evaluate(() => window.__shop.shots(600));
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(4000);
  const shots = await page.evaluate(() => window.__shop.shots(600));
  await mkdir(out, { recursive: true });
  for (const [id, data] of Object.entries(shots)) {
    await writeFile(path.join(out, `${id}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
  }
  console.log(`${Object.keys(shots).length} tiles → ${path.relative(root, out)}`);
} finally {
  await browser.close();
  await server.close();
}
