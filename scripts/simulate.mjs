// SIMULATED TRAFFIC. Proves the experiment pipeline end to end; NOT real parents.
// Each simulated parent is a real Flagsmith identity ("sim-parent-*", trait simulated=true):
// Flagsmith decides the variant and records the exposure; we then emit conversion events
// with assumed "true" rates below. The rates are inputs, so the result only shows that the
// pipeline + stats recover a planted effect. Real conclusions need real visitors.
import { Flagsmith } from '@flagsmith/nodejs';
import { loadEnv, FS_API, FS_EVENTS } from './env.mjs';

const N = Number(process.argv[2] || 3000);
const SEED = Number(process.env.SEED || 42);
const TRUE = { // planted effect (assumption, documented in README)
  classic:     { subscribe: 0.050, previewMean: 0.35, alerts: 0.030 },
  story_first: { subscribe: 0.066, previewMean: 0.90, alerts: 0.030 },
};
let s = SEED; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const poisson = (l) => { let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= rnd(); } while (p > L); return k - 1; };

const e = loadEnv();
const fs = new Flagsmith({ environmentKey: e.FS_SERVER_KEY, apiUrl: FS_API, enableEvents: true,
  eventProcessorConfig: { eventsApiUrl: FS_EVENTS } });
const tally = {};
const run = Date.now().toString(36);
for (let i = 0; i < N; i += 25) {
  await Promise.all(Array.from({ length: Math.min(25, N - i) }, async (_, j) => {
    const id = `sim-parent-${run}-${i + j}`;
    const hour = Math.floor(rnd() * 24);
    const flag = await fs.getExperimentFlag('parent_hero', id, { simulated: true, local_hour: hour }); // exposure
    const v = flag?.value === 'story_first' ? 'story_first' : 'classic';
    const t = (tally[v] ||= { parents: 0, subscribe: 0, previews: 0, alerts: 0 }); t.parents++;
    const plays = poisson(TRUE[v].previewMean);
    for (let k = 0; k < plays; k++) fs.trackEvent('episode_preview_play', { identifier: id });
    t.previews += plays;
    if (rnd() < TRUE[v].subscribe) { fs.trackEvent('subscribe_click', { identifier: id }); t.subscribe++; }
    if (rnd() < TRUE[v].alerts) { fs.trackEvent('alerts_signup', { identifier: id }); t.alerts++; }
  }));
  if (i % 500 === 0) await fs.flushEvents();
}
await fs.flushEvents(); await fs.close?.();
console.log(JSON.stringify({ simulated: true, run, N, planted: TRUE, observedBySimulator: tally }, null, 1));
