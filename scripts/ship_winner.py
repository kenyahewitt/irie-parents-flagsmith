"""Ship the winner on Flagsmith Cloud: complete the experiment and serve one version to everyone
with the SAME parent_hero flag (no redeploy). Human-approved only.
Usage: python3 scripts/ship_winner.py story_first|classic --yes [Development|Production]"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from fs_cloud import Cloud, load_env
if len(sys.argv) < 3 or sys.argv[2] != "--yes":
    raise SystemExit("Refusing: pass the winner and --yes after a human has read the results.")
winner = sys.argv[1]; env_name = sys.argv[3] if len(sys.argv) > 3 else "Development"
if winner not in ("story_first", "classic"): raise SystemExit("winner must be story_first or classic")
c = Cloud(); e = load_env(); ek = e[f"FS_{env_name.upper()}_CLIENT_KEY"]; xid = e[f"FS_{env_name.upper()}_EXPERIMENT_ID"]
body = {"rollout_decision": "control"}
if winner == "story_first":
    feat = c.get(f"environments/{ek}/experiments/{xid}/")["feature"]
    fid = feat["id"] if isinstance(feat, dict) else feat
    opt = next(o for o in c.list(f"projects/{e['FS_PROJECT_ID']}/features/{fid}/mv-options/") if o["string_value"] == "story_first")
    body = {"rollout_decision": "variant", "rollout_variant": opt["id"]}
c.post(f"environments/{ek}/experiments/{xid}/complete/", json=body)
print(f"Shipped in {env_name}: experiment {xid} completed, parent_hero now serves {winner} to everyone.")
