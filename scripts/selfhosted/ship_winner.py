"""Ship the winner with the SAME flag (human-approved step; NOT run automatically).
# Legacy: the original self-hosted Flagsmith OSS version. The default is now Flagsmith Cloud (scripts/ship_winner.py).

Usage: python3 scripts/ship_winner.py story_first --yes
1. Completes the experiment (results freeze; flag unlocks).
2. Sets parent_hero's environment value to the winner and its split to 0%,
   so 100% of parents get the winning hero. No redeploy needed.
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from fs_admin import Admin, load_env
if len(sys.argv) < 3 or sys.argv[2] != "--yes":
    raise SystemExit("Refusing: pass the winner and --yes after a human has read the results.")
winner = sys.argv[1]
a = Admin(); e = load_env(); ek = e["FS_CLIENT_KEY"]; env_id = int(e["FS_ENV_ID"])
a.post(f"environments/{ek}/experiments/{e['FS_EXPERIMENT_ID']}/complete/")
feat = [f for f in a.get(f"projects/{e['FS_PROJECT_ID']}/features/?search=parent_hero")["results"] if f["name"] == "parent_hero"][0]
fs = [s for s in a.get(f"features/featurestates/?environment={env_id}&feature={feat['id']}")["results"]
      if not s.get("feature_segment") and not s.get("identity")][0]
a.patch(f"features/featurestates/{fs['id']}/", json={"enabled": True,
    "feature_state_value": {"type": "unicode", "string_value": winner},
    "multivariate_feature_state_values": [{"id": mv["id"], "multivariate_feature_option": mv["multivariate_feature_option"],
        "percentage_allocation": 0} for mv in fs.get("multivariate_feature_state_values", [])]})
print(f"Shipped: parent_hero = {winner} for everyone.")
