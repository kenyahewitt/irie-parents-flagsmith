"""Flagsmith Cloud experiment helper: status | start | pause | refresh | results  [Development|Production]
`complete` is deliberately not here: use scripts/ship_winner.py (human-approved)."""
import sys, os, json, time
sys.path.insert(0, os.path.dirname(__file__))
from fs_cloud import Cloud, load_env
cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
env_name = sys.argv[2] if len(sys.argv) > 2 else "Development"
c = Cloud(); e = load_env()
base = f"environments/{e[f'FS_{env_name.upper()}_CLIENT_KEY']}/experiments/{e[f'FS_{env_name.upper()}_EXPERIMENT_ID']}/"
if cmd in ("start", "pause"): print({k: v for k, v in (c.post(base + f"{cmd}/") or {}).items() if k in ("id", "status", "started_at")})
elif cmd == "refresh":
    for p in ("exposures/refresh/", "results/refresh/"):
        try: c.post(base + p)
        except RuntimeError as x: print("refresh", p, x)
    time.sleep(5)
    print(json.dumps({"exposures": c.get(base + "exposures/"), "results": c.get(base + "results/")}, indent=1))
elif cmd == "results": print(json.dumps({"exposures": c.get(base + "exposures/"), "results": c.get(base + "results/")}, indent=1))
else:
    x = c.get(base); print(json.dumps({k: x.get(k) for k in ("id", "name", "status", "started_at", "ended_at")}, indent=1))
