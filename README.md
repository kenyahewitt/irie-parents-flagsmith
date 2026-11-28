# Irie Parents: one honest A/B test, shipped with Flagsmith

A parent-facing landing page for **IRIE Kids TV** (original cartoons for kids). Every visible
decision on the page is a Flagsmith flag, and the hero is an **A/B test run with Flagsmith
Experimentation on Flagsmith Cloud** (free plan, managed Flagsmith warehouse).

> **Data status (Nov 28, 2026):** no real parents have visited yet (the Production experiment started Nov 28). Every number in this repo
> comes from **SIMULATED parents** (`scripts/simulate.mjs`, `scripts/browser_sim.mjs`) sent to
> the Flagsmith Cloud **Development** environment. The simulation proves the flags, the event
> pipeline and the stats work end to end. It is **not** a real-world result. The **Production**
> environment has the same experiment created but not started, so it stays clean for real traffic.

## The question

**Do parents subscribe more when the page shows them the show (characters + a 1-minute
episode) than when it describes the show?**

| | `classic` (control) | `story_first` (treatment) |
|---|---|---|
| Hero | Text promise: "Bright, kind cartoons…" + Subscribe + a secondary "watch" button | "Meet the Wonder Crew" character cards + inline 48-second episode player + Subscribe |
| Hypothesis | | Parents judge kids' content by seeing it, not by reading claims, so story_first lifts subscribe rate |

**Metrics** (created in Flagsmith Experimentation, computed by Flagsmith's Bayesian engine):

| Metric | Event | Aggregation | Role | Expected |
|---|---|---|---|---|
| Parent subscribe rate | `subscribe_click` | occurrence | **primary** | increase |
| Episode previews played | `episode_preview_play` | count | secondary | increase |
| Alerts sign-up rate | `alerts_signup` | occurrence | guardrail | should not decrease |

**Decision rule (fixed before any data):** ship `story_first` when Flagsmith's chance to win on
the primary metric is ≥ 95%, the guardrail isn't clearly down (chance to win > 5%), and the split
passes the SRM check. Planned sample: about 4,300 to 5,050 parents per version, depending on the
observed baseline (4.7% to 5.5%). That is enough to detect a 25% relative lift at 95% confidence
and 80% power.

## How Flagsmith is used (four patterns)

| Flag | Type | Pattern | What it does |
|---|---|---|---|
| `parent_hero` | multivariate (`classic` / `story_first`, 50/50) | **A/B experiment** | Picks the hero. `getExperimentFlag()` evaluates it and records the `$flag_exposure` event in the same call, at the point of render. |
| `alerts_signup_form` | boolean | **Kill switch** | Turns the new-episode alerts form off instantly, with no redeploy (`scripts/kill_switch.py off`). |
| `episode_shelf_v2` | boolean + segment `shelf_rollout_25pct` (PERCENTAGE_SPLIT 25) | **Gradual rollout** | Shows the new thumbnail shelf to a stable 25% of parents. Raise the percentage to roll it out. |
| `bedtime_mode` | boolean + segment `evening_visitors` (`local_hour` ≥ 19 or < 6) | **Segment targeting** | Calm low-light palette, with bedtime episodes moved first, for evening visitors. |

Flags, segments, segment overrides (in both Development and Production), metrics, the
experiment and the server-side key are created **from code** by `scripts/bootstrap_cloud.py`
through the Flagsmith Admin API. It is idempotent: run it again and it creates nothing new.
`scripts/verify_cloud.py` reads everything back.

Cloud projects use **v2 feature versioning**, so overrides and toggles are published as new
environment feature versions (`/environments/{id}/features/{id}/versions/`), not by editing
feature states directly. The scripts handle that.

## Verified end to end (Nov 28, 2026, against Flagsmith Cloud)

* **Server-side evaluation** (server-side environment key, `GET /api/server-flags`), 200 distinct
  identities: `parent_hero` 105 classic / 95 story_first; `episode_shelf_v2` on for 50/200 (25%);
  `bedtime_mode` off for all at 2 PM, on at 9 PM.
* **Browser SDK** through the same-origin proxy: flags load, the exposure and conversion events
  POST to the Flagsmith events API (HTTP 202), tagged with the experiment id.
* **Kill switch:** `scripts/kill_switch.py off` published a new version and the alerts form was
  gone on the next reload (about 3 s later). `on` brought it back. Screenshots: `shots/05-*`, `shots/06-*`.
* **Experimentation:** after 1,200 SIMULATED parents, Flagsmith Cloud's exposure and result counts
  matched the simulator's tallies (plus 2 browser test visits) exactly.

## Architecture

```
 Browser (landing page, @flagsmith/flagsmith 12.5, public client-side env key)
   │  identify(parent-id) + traits {local_hour}
   │  getExperimentFlag('parent_hero')  ──► $flag_exposure event
   │  trackEvent('subscribe_click' | 'episode_preview_play' | 'alerts_signup')
   ▼
 server.mjs (Express, 127.0.0.1:5180)
   ├─ /fs/api/*         same-origin proxy → edge.api.flagsmith.com (flags)
   ├─ /fs/events/*      same-origin proxy → events.api.flagsmith.com (exposures + conversions)
   ├─ /api/server-flags server-side evaluation with the server-side env key (@flagsmith/nodejs)
   ├─ /api/experiment   experiment + exposures + results via the Admin API key (server-side only)
   └─ /dashboard.html   results view + decision rule
   ▼
 Flagsmith Cloud (free plan) · project "Irie Parents" · Development + Production
   ├─ flags, segments, segment overrides (v2 feature versioning)
   └─ Experimentation: managed Flagsmith warehouse → Bayesian lift / 95% interval / chance to win
```

Keys stay in the server process. The browser only ever gets the client-side environment key,
which is public by design.

## Results dashboard (`/dashboard.html`)

* A verdict card that applies the decision rule: **Ship / Keep running / Keep classic / Guardrail tripped**.
* For each metric: counts, rate or mean, Flagsmith's chance to win, and a 95% interval drawn against zero.
* An **independent check**: a Beta-Binomial Monte Carlo of P(story_first > classic), computed in the
  page from the same counts, which should agree with Flagsmith's engine.
* An SRM (sample ratio mismatch) check. The dashboard computes a chi-square itself when the engine returns none.
* A sample-size progress bar against the planned per-version size.
* A "Ship the winner" step: `python3 scripts/ship_winner.py story_first --yes` completes the
  experiment in Flagsmith and serves the winner to everyone with the **same flag**
  (human-approved, never automatic).

## Results so far: ALL SIMULATED

**Flagsmith Cloud, Development environment, Nov 28, 2026** (`results/cloud-sim-wave1.json`):
1,200 simulated parents (601 per version, split exactly even; plus 2 browser test visits on classic).

| Metric (SIMULATED) | classic | story_first | Flagsmith chance story_first wins |
|---|---|---|---|
| Subscribe rate (primary) | 33 / 601 (5.49%) | 35 / 601 (5.82%) | 59.6% (independent check 59.8%) |
| Previews per parent | 0.33 | 0.89 | 100% (+170%) |
| Alerts sign-up (guardrail) | 2.83% | 2.33% | 27.4% (not tripped) |

Verdict by the rule: **keep the test running** (14% of the planned sample).

**Earlier self-hosted run (Nov 20, 2026, SIMULATED, 10,360 parents)**, kept for the pipeline proof
(`results/RESULTS.md`): at the planned sample size story_first had 88.8% chance to win on subscribe
(+10.9%, 95% interval −6.7% to +28.5%) and +156% previews. Verdict: no clear winner, keep classic.
The rule stopped a premature ship.

The planted "true" rates in the simulator are inputs (subscribe 5.0% vs 6.6%, previews 0.35 vs
0.90, alerts 3.0% both). Simulations only show that the pipeline and stats recover a planted
effect. **Real conclusions need real parents.**

## Run it

```bash
# needs Node 20+, Python 3 + requests, and the Flagsmith Cloud admin key at
# /home/box/secrets/flagsmith_cloud_admin.key (mode 600)
npm ci
./run.sh                                     # bootstrap_cloud (idempotent) → build → serve on :5180
python3 scripts/verify_cloud.py              # read back flags, segments, overrides, experiment
python3 scripts/experiment.py status         # Development experiment
open http://127.0.0.1:5180/?debug            # flag inspector overlay
open http://127.0.0.1:5180/?hour=21&debug    # bedtime_mode segment
python3 scripts/kill_switch.py off           # kill switch; reload → alerts form gone; `on` to restore
node scripts/simulate.mjs 1200               # SIMULATED traffic (server SDK) → Development only
python3 scripts/experiment.py refresh        # Flagsmith recomputes exposures + results
open http://127.0.0.1:5180/dashboard.html
```

The original self-hosted Flagsmith OSS version (Docker, Postgres warehouse) is kept in
`scripts/selfhosted/` and runs with `FS_TARGET=local`.

### Secrets
Never committed, never printed:
* `/home/box/secrets/flagsmith_cloud_admin.key`: Organisation Admin API key (scripts only).
* `/home/box/secrets/flagsmith_cloud_server.key`: server-side environment key (Development).
* `/home/box/secrets/flagsmith_cloud.env`: project/environment/experiment ids and the public client keys.

`.gitignore` excludes `*.key`, `*.env`, `.env*` and `secrets/`.

## Live (Nov 28, 2026)

* The parents page is live at https://irie-kids-tv.netlify.app/parents/ (`noindex`). A Netlify Function
  evaluates flags server-side with the **Production** server-side key and records exposures and clicks.
  The browser never gets a Flagsmith key.
* The **Production** experiment (#1733) was started Nov 28, 2026. **No real results yet**: there is no
  traffic source, so real conclusions have to wait for real parents. Everything in "Results so far" is simulated.
* Demo video (unlisted): https://youtu.be/wdjTva4ou5Y
* Rollback: set `IRIE_PARENTS_ENABLED=false` in Netlify and redeploy (page shows classic, no tracking), or
  turn off `parent_hero` in Flagsmith.

Next: route real parent traffic to the page (e.g. from the channel's About link), run to the planned
sample size, and report the result, including "no clear winner yet" if that's what happens.

## Kid-safety notes
Parent-facing page. No ads, no tracking beyond first-party experiment events tied to a random
ID, and no personal data leaves the browser (in this build the alerts email is stored locally
only). There is no crypto or third-party character IP.
