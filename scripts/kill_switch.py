"""Flip the alerts_signup_form kill switch in a Flagsmith Cloud environment (v2 feature versioning).
Usage: python3 scripts/kill_switch.py off|on|status [Development|Production]   (default: Development)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from fs_cloud import Cloud, load_env
cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
env_name = sys.argv[2] if len(sys.argv) > 2 else "Development"
c = Cloud(); e = load_env(); P = e["FS_PROJECT_ID"]; env_id = e[f"FS_{env_name.upper()}_ENV_ID"]
f = next(x for x in c.list(f"projects/{P}/features/?search=alerts_signup_form") if x["name"] == "alerts_signup_form")
vs = sorted([v for v in c.list(f"environments/{env_id}/features/{f['id']}/versions/") if v["is_live"]], key=lambda v: v["live_from"], reverse=True)
st = next(s for s in c.list(f"environments/{env_id}/features/{f['id']}/versions/{vs[0]['uuid']}/featurestates/") if not s.get("feature_segment"))
if cmd in ("on", "off"):
    want = cmd == "on"
    if st["enabled"] != want:
        c.post(f"environments/{env_id}/features/{f['id']}/versions/", json={"publish_immediately": True,
            "description": f"kill switch {cmd}", "feature_states_to_update": [{"id": st["id"], "enabled": want,
            "feature_state_value": st["feature_state_value"]}]})
    print(f"alerts_signup_form in {env_name}: {'ON' if want else 'OFF'}")
else:
    print(f"alerts_signup_form in {env_name}: {'ON' if st['enabled'] else 'OFF'}")
