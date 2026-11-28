# Experiment results: SIMULATED traffic (pipeline proof, not real parents)

Experiment: **Hero: classic vs story_first** (`parent_hero`, 50/50, 100% rollout), self-hosted Flagsmith OSS,
events stored in the Flagsmith Postgres database. Planted "true" rates: subscribe 5.0% vs 6.6%,
previews 0.35 vs 0.90 per parent, alerts 3.0% vs 3.0%.

Simulated traffic:
- wave 1: 3,000 parents, server SDK, seed 42 (`sim-wave1.json`)
- wave 2: 4,000 parents, seed 7 (`sim-wave2.json`)
- browser-driven: 60 parents through the real page in headless Chrome (`simb-*`)
- wave 3: 3,300 parents, seed 2026, run to reach the planned sample size (`sim-wave3.json`)

| Snapshot (Flagsmith computed, ET) | classic n | story_first n | Subscribe (c / t) | Lift [95% interval] | P(t wins) |
|---|---|---|---|---|---|
| 1, Nov 20 11:51 AM | 1,466 | 1,534 | 69 / 83 (4.71% / 5.41%) | +15.0% [−20.8%, +50.7%] | 79.4% |
| 2, Nov 20 11:57 AM | 3,458 | 3,602 | 164 / 202 (4.74% / 5.61%) | +18.2% [−5.5%, +42.0%] | 93.4% |
| 3, Nov 20 12:02 PM | 5,107 | 5,253 | 270 / 308 (5.29% / 5.86%) | +10.9% [−6.7%, +28.5%] | 88.8% |

At snapshot 3: previews 1,804 / 4,750 (0.35 vs 0.90 per parent, +156%, P = 100%); alerts 132 / 157
(2.58% / 2.99%, P = 87.7%, guardrail OK); SRM p = 0.151 (fair split).

**Integrity check:** the Flagsmith counts equal the simulator tallies plus the browser run, exactly
(classic 5,078 + 29 = 5,107 parents, 269 + 1 = 270 subscribes; story_first 5,222 + 31 = 5,253, 307 + 1 = 308).

**Caveat:** the simulator uses a simple LCG random generator. Observed rates drifted from the
planted ones (classic 5.29% vs 5.0%, story_first 5.86% vs 6.6%), so even the planted +32% lift
showed up as only +10.9%. That is exactly why the rule waits for evidence. Real conclusions
need real visitors.
