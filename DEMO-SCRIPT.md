# Demo video script (2:47) — matches demo/demo.mp4

`demo/demo.mp4` is a captioned, silent slideshow (1920x1080, 2:47) built headlessly from **real**
screenshots of the local app running against Flagsmith Cloud (`shots/`) and **real** command
output (`demo/src/`). It contains **no Flagsmith UI**, real or imitated. Rebuild with
`node demo/make_slides.mjs && bash demo/make_video.sh`. Voiceover is optional: read the lines below.

| Time | Slide | Narration (optional) |
|---|---|---|
| 0:00 | Title | "Irie Parents: Show, Don't Tell. Toggle Wars Track 01, on Flagsmith Cloud." |
| 0:07 | The question | "IRIE Kids TV makes original cartoons. Parents decide in seconds. Should our page tell them about the show, or show them? We tested it instead of guessing." |
| 0:17 | classic hero | "This is classic, the control: a written promise. The parent_hero multivariate flag picks the version, 50/50." |
| 0:27 | story_first hero | "This is story_first: the Wonder Crew and a 48-second episode. getExperimentFlag records the exposure right at render. The overlay shows the live flag values." |
| 0:38 | verify_cloud.py | "Everything was created from code by bootstrap_cloud.py: four flags, two segments, overrides in Development and Production, three metrics and the experiment." |
| 0:52 | Kill switch ON | "alerts_signup_form is the kill switch. Right now the alerts form shows." |
| 1:00 | kill_switch.py off | "I flip it off through the API. Three seconds later the page reloads without it. No redeploy." |
| 1:09 | Kill switch OFF | "Gone. Turning it back on restores it the same way." |
| 1:17 | Shelf v2 | "episode_shelf_v2 is a gradual rollout: a stable 25% of parents see the new shelf." |
| 1:27 | Bedtime | "bedtime_mode targets a segment: after 7 PM local time the page goes calm and puts bedtime episodes first." |
| 1:37 | Server-side check | "With the server-side key, 200 identities split 105 to 95, and exactly 25% got the new shelf." |
| 1:48 | Events (SIMULATED) | "Exposures and conversions flow into Flagsmith Experimentation's managed warehouse. These are simulated parents, and Flagsmith's counts match the simulator exactly." |
| 2:00 | Dashboard (SIMULATED) | "Flagsmith's Bayesian engine: story_first gets far more previews, but only a 59.6% chance to win on subscribes. Our rule says ship at 95%. So: keep running." |
| 2:18 | Planned-size run (SIMULATED) | "At the full planned sample in our earlier self-hosted run: previews up 156%, subscribes only 88.8%. No clear winner. The rule stopped us shipping on a hunch." |
| 2:29 | ship_winner.py | "Shipping is one human-approved command. It completes the experiment and serves the winner with the same flag." |
| 2:39 | Close | "Flags to ship, Experimentation to decide. Next: real parents on the IRIE Kids TV site." |

If real parent traffic arrives before submission, replace slides 12–14 with the real Production
experiment and keep the simulation as a short "pipeline proof" aside. If Devon records a screen
capture of the real Flagsmith Cloud UI (Experiments page, Features page), it can replace the
`verify_cloud.py` slide.
