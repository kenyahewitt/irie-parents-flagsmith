const $ = (s) => document.querySelector(s);
const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
const NAMES = { control: 'classic (control)', story_first: 'story_first' };

// Independent check: P(story_first > control) from Beta(1+conv, 1+n-conv) posteriors, Monte Carlo.
function gammaSample(k) { // Marsaglia-Tsang, k >= 1
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) { let x, v; do { const u1 = Math.random(), u2 = Math.random(); x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0);
    v = v * v * v; const u = Math.random(); if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v; }
}
const betaSample = (a, b) => { const x = gammaSample(a); return x / (x + gammaSample(b)); };
function probBBeatsA(a, b, draws = 40000) {
  let w = 0; for (let i = 0; i < draws; i++) if (betaSample(1 + b.sum, 1 + b.n - b.sum) > betaSample(1 + a.sum, 1 + a.n - a.sum)) w++;
  return w / draws;
}
// Required identities per arm to detect `mde` relative lift at 95% / 80% power.
const nPerArm = (p, mde) => Math.ceil(2 * (1.96 + 0.8416) ** 2 * p * (1 - p) / (p * mde) ** 2);
// Our own SRM chi-square (1 dof) in case the engine returns null.
function srm(a, b) { const t = a + b, e = t / 2, chi = ((a - e) ** 2 + (b - e) ** 2) / e; return erfc(Math.sqrt(chi / 2)); }
function erfc(x) { const t = 1 / (1 + 0.5 * x); return t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); }

function ciBar(inf) {
  const lo = Math.min(-0.5, inf.ci_low), hi = Math.max(0.5, inf.ci_high), sc = (v) => ((v - lo) / (hi - lo)) * 100;
  return `<div class="ci"><div class="zero" style="left:${sc(0)}%"></div><div class="rng" style="left:${sc(inf.ci_low)}%;width:${sc(inf.ci_high) - sc(inf.ci_low)}%"></div><div class="pt" style="left:${sc(inf.lift)}%"></div></div>
  <div class="small">lift ${inf.lift >= 0 ? '+' : ''}${pct(inf.lift)} · 95% interval ${pct(inf.ci_low)} to ${pct(inf.ci_high)}</div>`;
}

async function load() {
  const d = await (await fetch('/api/experiment')).json();
  const x = d.experiment, res = d.results?.results, mode = (await (await fetch('/api/mode')).json()).mode;
  $('#banner').innerHTML = mode === 'simulated' ? '<div class="sim">⚠ SIMULATED DATA: traffic below comes from scripts/simulate.mjs with planted conversion rates. It proves the pipeline, not a real-world result.</div>' : '';
  $('#hyp').textContent = 'Hypothesis: ' + x.hypothesis;
  $('#asof').textContent = res?.as_of ? 'Flagsmith computed at ' + new Date(res.as_of).toLocaleString() : 'not computed yet';
  if (!res?.payload) { $('#verdict').innerHTML = '<h2>Waiting for data</h2>'; return; }
  const byId = Object.fromEntries(x.metrics.map((m) => [m.metric, m]));
  let primary = null, guardOk = true, cards = '';
  for (const m of res.payload.metrics) {
    const tk = 'story_first' in m.variants ? 'story_first' : Object.keys(m.variants).find((k) => k !== 'control'); // Cloud labels an un-keyed variation ''
    const meta = byId[m.metric_id], c = m.variants.control, t = m.variants[tk], inf = m.inference?.[tk];
    const occ = meta.aggregation === 'occurrence';
    const mc = occ ? probBBeatsA(c, t) : null;
    const role = meta.expected_direction === 'increase' && !primary ? 'primary' : meta.expected_direction.startsWith('not_') ? 'guardrail' : 'secondary';
    if (role === 'primary') primary = { meta, c, t, inf, mc };
    if (role === 'guardrail' && inf && inf.chance_to_win < 0.05) guardOk = false;
    const fmt = (v) => occ ? pct(v.sum / v.n, 2) : (v.sum / v.n).toFixed(2) + ' / parent';
    cards += `<div class="card"><h2>${meta.metric_name}<span class="tag">${role}</span></h2>
      <table><tr><th>variant</th><th>parents</th><th>${occ ? 'converted' : 'total'}</th><th>${occ ? 'rate' : 'mean'}</th></tr>
      ${[['control', c], ['story_first', t]].map(([k, v]) => `<tr><td>${NAMES[k]}</td><td>${v.n}</td><td>${v.sum}</td><td>${fmt(v)}</td></tr>`).join('')}</table>
      ${inf ? `<div class="bar"><i style="width:${inf.chance_to_win * 100}%"></i></div>
      <div><b>${pct(inf.chance_to_win)}</b> chance story_first beats classic <span class="small">(Flagsmith)</span>${mc != null ? ` · <b>${pct(mc)}</b> <span class="small">(independent check)</span>` : ''}</div>${ciBar(inf)}` : '<p class="small">not enough data</p>'}</div>`;
  }
  $('#metrics').innerHTML = cards;
  const p = primary, cw = p?.inf?.chance_to_win ?? 0.5;
  let cls = 'wait', head = 'Keep the test running', why = `Flagsmith gives story_first a ${pct(cw)} chance to win on ${p.meta.metric_name}. The rule we set before starting: ship at ≥ 95% with the guardrail healthy.`;
  if (cw >= 0.95 && guardOk) { cls = 'ship'; head = 'Ship story_first'; why = `${pct(cw)} chance to win (rule: ≥ 95%) and the alerts guardrail did not drop.`; }
  else if (cw <= 0.05) { cls = 'keep'; head = 'Keep classic'; why = `story_first has only a ${pct(cw)} chance to win.`; }
  else if (!guardOk) { cls = 'keep'; head = 'Guardrail tripped'; why = 'Alerts sign-ups look worse under story_first.'; }
  const base0 = p.c.sum / p.c.n, need0 = nPerArm(base0, 0.25), have0 = Math.min(p.c.n, p.t.n);
  if (cls === 'wait' && have0 >= need0) { cls = 'keep'; head = 'No clear winner at the planned sample size'; why = `story_first has a ${pct(cw)} chance to win on ${p.meta.metric_name}, below the 95% bar, with ${have0.toLocaleString()} parents per version (planned ${need0.toLocaleString()}). Keep classic, or design a bigger follow-up test. Don't call a win on a hunch.`; }
  $('#verdict').className = 'verdict ' + cls; $('#verdict').innerHTML = `<h2>${head}</h2><div>${why}</div>`;
  const s = res.payload.srm_p_value ?? srm(p.c.n, p.t.n);
  $('#srm').innerHTML = `Configured 50/50 → observed ${p.c.n} / ${p.t.n}. SRM p-value <b class="${s < 0.001 ? 'bad' : 'good'}">${s.toFixed(3)}</b> ${s < 0.001 ? '(split broken: do not trust results)' : '(consistent with a fair split)'}${res.payload.srm_p_value == null ? ' <span class="small">computed here; engine returned none</span>' : ''}`;
  const base = p.c.sum / p.c.n, need = nPerArm(base, 0.25), have = Math.min(p.c.n, p.t.n);
  $('#power').innerHTML = `To reliably detect a 25% relative lift from a ${pct(base, 2)} baseline (95% confidence, 80% power) we need about <b>${need.toLocaleString()}</b> parents per version. We have <b>${have.toLocaleString()}</b> (${pct(Math.min(1, have / need), 0)}).<div class="bar"><i style="width:${Math.min(100, (have / need) * 100)}%"></i></div>`;
}
$('#refresh').onclick = async () => { const r = await (await fetch('/api/refresh', { method: 'POST' })).json(); alert('Refresh requested: ' + JSON.stringify(r) + ' (Flagsmith rate-limits to once per 5 min)'); setTimeout(load, 3000); };
load();
