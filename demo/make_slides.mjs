// Renders demo slides (1920x1080) from REAL screenshots in ../shots and REAL command output in src/.
// No Flagsmith UI is shown or imitated. Run: node demo/make_slides.mjs  then  bash demo/make_video.sh
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
const D = path.dirname(new URL(import.meta.url).pathname), ROOT = path.join(D, '..');
const img = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'shots', f)).toString('base64');
const txt = (f) => fs.readFileSync(path.join(D, 'src', f), 'utf8').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const SIM = '<div class="sim">SIMULATED TRAFFIC · pipeline proof, not real parents</div>';
const slides = [
  { id: '01', dur: 7, kind: 'title', h: 'Irie Parents: Show, Don\'t Tell', s: 'Toggle Wars · Track 01 "Test Something Real" · built on Flagsmith Cloud (free plan)' },
  { id: '02', dur: 10, kind: 'title', h: 'Should a kids\' channel tell parents about the show, or show them?', s: 'IRIE Kids TV makes original cartoons for ages 1–11. Parents decide in seconds. Instead of guessing, we put every decision on the page behind a Flagsmith flag and A/B tested the hero.' },
  { id: '03', dur: 10, kind: 'shot', f: '01-hero-classic.png', c: 'Variant "classic" (control): a written promise + Subscribe. Chosen by the parent_hero multivariate flag (50/50).' },
  { id: '04', dur: 11, kind: 'shot', f: '01-hero-story_first.png', c: 'Variant "story_first": meet the Wonder Crew + a 48-second episode. getExperimentFlag() records the exposure at render. The overlay shows live flag values.' },
  { id: '05', dur: 14, kind: 'term', f: 't_verify.txt', c: 'All four flags, both segments, the overrides, 3 metrics and the experiment were created from code by bootstrap_cloud.py (idempotent), read back here via the Admin API.' },
  { id: '06', dur: 8, kind: 'shot', f: '05-kill-switch-on.png', c: 'Kill switch: alerts_signup_form is ON, so the "new episode" alerts form shows at the bottom.' },
  { id: '07', dur: 9, kind: 'term', f: 't_kill.txt', c: 'Flip it off through the API. The next page load, about 3 seconds later, no longer has the form. No redeploy.' },
  { id: '08', dur: 8, kind: 'shot', f: '06-kill-switch-off.png', c: 'Kill switch OFF: the alerts form is gone. Turning it back on restores it the same way.' },
  { id: '09', dur: 10, kind: 'shot', f: '04-episode-shelf-v2-rollout.png', c: 'Gradual rollout: episode_shelf_v2 shows the new thumbnail shelf to a stable 25% of parents (PERCENTAGE_SPLIT segment).' },
  { id: '10', dur: 10, kind: 'shot', f: '02-bedtime-mode-segment.png', c: 'Segment targeting: bedtime_mode turns on for local_hour ≥ 19 or < 6. Calmer colours, bedtime episodes first.' },
  { id: '11', dur: 11, kind: 'term', f: 't_server.txt', c: 'Server-side evaluation with the server-side environment key: 200 identities split 105/95, the shelf on for exactly 25%, bedtime only in the evening.' },
  { id: '12', dur: 12, kind: 'term', f: 't_events.txt', sim: true, c: 'Exposures and conversions flow to Flagsmith Experimentation (managed warehouse). Flagsmith\'s counts match the simulator exactly.' },
  { id: '13', dur: 18, kind: 'shot', f: '03b-results-dashboard-top.png', sim: true, c: 'Results from Flagsmith\'s Bayesian engine: story_first gets far more previews (100% chance to win) but only 59.6% on subscribe. Rule: ship at ≥ 95%. Verdict: keep running.' },
  { id: '14', dur: 11, kind: 'title', sim: true, h: 'At the planned sample size (10,360 simulated parents, earlier self-hosted run)', s: 'Previews +156% (100% chance to win). Subscribe +10.9%, 95% interval −6.7% to +28.5%, 88.8% chance to win. Below the 95% bar, so: no clear winner, keep classic. The rule stopped a ship on a hunch.' },
  { id: '15', dur: 10, kind: 'term', f: 't_ship.txt', c: 'Shipping is one human-approved command: it completes the experiment and serves the winner with the same flag.' },
  { id: '16', dur: 8, kind: 'title', h: 'Flags to ship. Experimentation to decide.', s: 'Next: the same page on the IRIE Kids TV site with the Production environment, to test with real parents. All numbers shown so far are simulated.' },
];
const CSS = `*{box-sizing:border-box}body{margin:0;width:1920px;height:1080px;background:#0f1222;color:#eef;font-family:Nunito,'DejaVu Sans',sans-serif;overflow:hidden;position:relative}
.cap{position:absolute;left:0;right:0;bottom:0;height:170px;background:#1b1f3a;border-top:4px solid #f97316;padding:26px 70px;font-size:36px;line-height:1.3;display:flex;align-items:center}
.stage{position:absolute;top:30px;left:0;right:0;bottom:200px;display:flex;justify-content:center;align-items:flex-start}
.stage img{max-width:1800px;max-height:850px;border-radius:14px;box-shadow:0 10px 40px #0008;object-fit:contain;object-position:top}
pre{margin:0;background:#0a0c16;color:#d7ffd9;border-radius:14px;padding:30px 40px;font:24px/1.38 'DejaVu Sans Mono',monospace;max-width:1820px;white-space:pre-wrap;border:1px solid #2b3160}
.t{display:flex;flex-direction:column;justify-content:center;height:100%;padding:0 140px}.t h1{font-size:76px;margin:0 0 34px;line-height:1.12}.t p{font-size:40px;line-height:1.4;color:#c9cdf0;margin:0}
.brand{position:absolute;top:30px;right:50px;font-size:26px;color:#8b90c0}
.sim{position:absolute;top:24px;right:40px;background:#f59e0b;color:#111;font-weight:800;font-size:28px;padding:10px 22px;border-radius:10px;z-index:3}`;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
fs.mkdirSync(path.join(D, 'slides'), { recursive: true });
const list = [];
for (const s of slides) {
  let body;
  if (s.kind === 'title') body = `<div class="t"><h1>${s.h}</h1><p>${s.s}</p></div><div class="brand">IRIE Kids TV × Flagsmith</div>`;
  else if (s.kind === 'shot') body = `<div class="stage"><img src="${img(s.f)}"></div><div class="cap">${s.c}</div>`;
  else body = `<div class="stage" style="padding-top:20px"><pre>${txt(s.f)}</pre></div><div class="cap">${s.c}</div>`;
  await p.setContent(`<html><head><style>${CSS}</style></head><body>${s.sim ? SIM : ''}${body}</body></html>`);
  const out = path.join(D, 'slides', `${s.id}.png`); await p.screenshot({ path: out });
  list.push(`file '${out}'\nduration ${s.dur}`);
}
fs.writeFileSync(path.join(D, 'slides', 'list.txt'), list.join('\n') + '\n');
fs.writeFileSync(path.join(D, 'slides', 'total_seconds'), String(slides.reduce((a, s) => a + s.dur, 0)));
await b.close();
console.log('slides:', slides.length, 'total seconds:', slides.reduce((a, s) => a + s.dur, 0));
