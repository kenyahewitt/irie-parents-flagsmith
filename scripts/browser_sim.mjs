// SIMULATED, browser-driven: real Chrome loads the real page as distinct parents ("simb-*"),
// so exposures and clicks travel the production path (browser SDK -> same-origin proxy -> Flagsmith).
import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:5180';
const N = Number(process.argv[2] || 60);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
const tally = {};
let s = 99; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
for (let i = 0; i < N; i++) {
  await page.goto(`${BASE}/?pid=simb-${Date.now().toString(36)}-${i}&sim&hour=${Math.floor(rnd() * 24)}`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__ready');
  const { variant } = await page.evaluate('window.__ready');
  const t = (tally[variant] ||= { parents: 0, subscribe: 0, preview: 0 }); t.parents++;
  if (rnd() < (variant === 'story_first' ? 0.5 : 0.25)) { await page.click('#preview'); t.preview++; }
  if (rnd() < 0.1) { await page.click('#subscribe'); t.subscribe++; }
  await page.evaluate('flagsmith_flush = 1');
  await new Promise((r) => setTimeout(r, 150));
  await page.goto('about:blank'); // pagehide -> flushEvents
}
await new Promise((r) => setTimeout(r, 1500));
await browser.close();
console.log(JSON.stringify({ simulated: true, browserDriven: true, N, tally }));
