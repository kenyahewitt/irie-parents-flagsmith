"""Experiment lifecycle helper: status | start | refresh | results | complete."""
# Legacy: the original self-hosted Flagsmith OSS version. The default is now Flagsmith Cloud (scripts/ship_winner.py).
import sys, os, json, time
sys.path.insert(0, os.path.dirname(__file__))
from fs_admin import Admin, load_env
a = Admin(); e = load_env(); ek = e["FS_CLIENT_KEY"]; xid = e["FS_EXPERIMENT_ID"]
base = f"environments/{ek}/experiments/{xid}/"
cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
if cmd == "start": print(a.post(base + "start/"))
elif cmd == "complete": print(a.post(base + "complete/"))
elif cmd == "refresh":
    for p in ("exposures/refresh/", "results/refresh/"):
        try: a.post(base + p)
        except SystemExit as x: print("refresh", p, x)
    time.sleep(4)
    print(json.dumps({"exposures": a.get(base + "exposures/"), "results": a.get(base + "results/")}, indent=1))
elif cmd == "results": print(json.dumps({"exposures": a.get(base + "exposures/"), "results": a.get(base + "results/")}, indent=1))
else:
    x = a.get(base); print(json.dumps({k: x.get(k) for k in ("id","name","status","started_at","ended_at","experiment_rollout")}, indent=1))
