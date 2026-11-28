# Toggle Wars submission: Irie Parents: Show, Don't Tell

**Track:** 01, Test Something Real
**Project name:** Irie Parents: Show, Don't Tell
**One-liner:** A kids' cartoon channel asked whether parents subscribe more when the page shows
them the show instead of describing it, and used Flagsmith flags and Flagsmith Experimentation
to test it instead of guessing.

**Repo:** https://github.com/kenyahewitt/irie-parents-flagsmith · **Demo video:** https://youtu.be/wdjTva4ou5Y (unlisted)
**Live page:** https://irie-kids-tv.netlify.app/parents/

## Problem
IRIE Kids TV makes original cartoons for ages 1–11. Parents decide in seconds whether a kids'
channel is worth their child's time. Our landing page could lead with a written promise
(classic) or show the characters and a 1-minute episode (story_first). Guessing is how small
creators waste their only traffic.

## Hypothesis
If parents first see the characters and a 1-minute episode preview (story_first) instead of a
text promise (classic), more of them will subscribe, because parents judge kids' content by
seeing it. Primary metric: subscribe rate (expect an increase). Secondary: episode previews per
parent. Guardrail: alerts sign-up rate must not decrease. Decision rule, set in advance: ship at
≥ 95% chance to win with the guardrail healthy and SRM passing, at a planned sample of about
4,300 to 5,000 parents per version.

## What we built
- A parent landing page where every visible decision is a Flagsmith flag:
  - `parent_hero`: a multivariate experiment flag (50/50). `getExperimentFlag()` records the exposure at render.
  - `alerts_signup_form`: a kill switch. Turning it off via the API removed the form on the next page load (about 3 seconds), with no redeploy.
  - `episode_shelf_v2`: a 25% percentage-split gradual rollout (verified: 50 of 200 identities).
  - `bedtime_mode`: segment targeting on a `local_hour` trait (after 7 PM or before 6 AM).
- On Flagsmith Cloud (free plan): `bootstrap_cloud.py` creates the flags, segments, segment
  overrides in Development and Production, the three Experimentation metrics, the experiment and
  a server-side key from code, idempotently, handling Cloud's v2 feature versioning.
- Browser SDK for flags and events through a same-origin proxy; server-side evaluation with the
  Node SDK and a server-side key.
- A results dashboard that reads Flagsmith's Bayesian results, applies the pre-set decision rule,
  cross-checks with an independent Beta-Binomial Monte Carlo, checks SRM, and tracks sample-size
  progress.
- One-command, human-approved ship-the-winner that completes the experiment and serves the winner
  with the same flag.
- The original version also runs on self-hosted open-source Flagsmith (kept in `scripts/selfhosted/`).

## Results
**No real parents have visited yet; all numbers below are from simulated traffic and are labelled that way.**
- Flagsmith Cloud, 1,200 simulated parents (601 per version): Flagsmith's exposure and conversion
  counts matched the simulator exactly. story_first: previews +170% (100% chance to win);
  subscribe 5.82% vs 5.49% (59.6% chance to win). Verdict by our rule: keep running.
- Earlier self-hosted run at the planned size, 10,360 simulated parents: previews +156% (100%),
  subscribe +10.9% (95% interval −6.7% to +28.5%, 88.8% chance to win). By our rule that is
  "no clear winner", so we did not ship it.
- Production experiment started Nov 28; no real results yet.

## How Flagsmith fits
Flags ship the features safely: kill switch, rollout and targeting. Experimentation decides
which version wins: exposures, metrics, a Bayesian chance to win and intervals. The same flag
rolls the winner out without a redeploy.

## What we learned
- Seeing beats reading for *engagement* (previews), but engagement isn't subscription. Measure
  the outcome you actually care about.
- Set the decision rule and sample size before looking. In the simulations it stopped a
  premature ship twice.
- On Flagsmith Cloud, overrides are published as feature versions, so automation needs the
  versions API rather than editing feature states directly.
