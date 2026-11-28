// Screenshots of each flag state, using real Flagsmith evaluations (identities prefixed "shot-").
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:5180';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 900 });
const want = { classic: null, story_first: null };
// Find one identity per variant: the split is deterministic per identity.
for (let i = 0; i < 40 && (!want.classic || !want.story_first); i++) {
  await page.goto(`${BASE}/?pid=shot-${i}&sim&hour=14&debug`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__ready');
  const r = await page.evaluate('window.__ready');
  if (r.error) throw new Error(r.error);
  if (!want[r.variant]) { want[r.variant] = i; await page.screenshot({ path: `shots/01-hero-${r.variant}.png`, fullPage: true }); }
}
await page.goto(`${BASE}/?pid=shot-${want.story_first}&sim&hour=21&debug`, { waitUntil: 'networkidle0' });
await page.waitForFunction('window.__ready'); await page.screenshot({ path: 'shots/02-bedtime-mode-segment.png', fullPage: true });
for (let i = 100; i < 160; i++) {
  await page.goto(`${BASE}/?pid=shot-${i}&sim&hour=14&debug`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__ready');
  if (await page.$('.shelf.v2')) { await page.screenshot({ path: 'shots/04-episode-shelf-v2-rollout.png', fullPage: true }); break; }
}
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`${BASE}/dashboard.html`, { waitUntil: 'networkidle0' }).catch(() => {});
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: 'shots/03-results-dashboard.png', fullPage: true });
await browser.close(); console.log('variants found at', want);
