"""Create the whole Flagsmith setup for 'Irie Parents' from code (idempotent-ish).

Org -> project -> environment -> server key -> warehouse (Flagsmith database)
-> flags (multivariate experiment flag, kill switch, gradual rollout, segment-targeted)
-> metrics -> experiment (created, NOT started; run scripts/start_experiment.py).
Keys go to /home/box/secrets/flagsmith.env (mode 600); nothing secret is printed.
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from fs_admin import Admin, save_env, load_env

a = Admin()
def find(items, **kw):
    for i in items:
        if all(i.get(k) == v for k, v in kw.items()): return i

orgs = a.get("organisations/")["results"]
org = (orgs[0] if os.environ.get("FS_TARGET") == "cloud" and orgs else None) or find(orgs, name="IRIE Kids TV") or a.post("organisations/", json={"name": "IRIE Kids TV"})
projs = a.get(f"projects/?organisation={org['id']}")
proj = find(projs, name="Irie Parents") or a.post("projects/", json={"name": "Irie Parents", "organisation": org["id"]})
envs = a.get(f"environments/?project={proj['id']}")
envs = envs["results"] if isinstance(envs, dict) else envs
env = find(envs, name="Development") or a.post("environments/", json={"name": "Development", "project": proj["id"]})
ek = env["api_key"]
print("org/project/env ids:", org["id"], proj["id"], env["id"])

e = load_env()
if "FS_SERVER_KEY" not in e:
    sk = a.post(f"environments/{ek}/api-keys/", json={"name": "irie-parents-server"})
    save_env({"FS_SERVER_KEY": sk["key"]})
save_env({"FS_CLIENT_KEY": ek, "FS_PROJECT_ID": str(proj["id"]), "FS_ENV_ID": str(env["id"])})

wh = a.get(f"environments/{ek}/warehouse-connections/")
wh = wh["results"] if isinstance(wh, dict) else wh
if not wh:
    wh = [a.post(f"environments/{ek}/warehouse-connections/", json=({"warehouse_type": "flagsmith", "name": "Flagsmith managed warehouse"} if os.environ.get("FS_TARGET") == "cloud"
                else {"warehouse_type": "postgres", "name": "Flagsmith database", "config": {"source": "flagsmith_database"}}))]
print("warehouse:", wh[0]["warehouse_type"], wh[0]["status"], wh[0].get("config"))

P = proj["id"]
feats = a.get(f"projects/{P}/features/?page_size=100")["results"]
def feature(name, **body):
    f = find(feats, name=name)
    if f: return f
    f = a.post(f"projects/{P}/features/", json={"name": name, **body}); feats.append(f); return f

hero = feature("parent_hero", type="MULTIVARIATE", initial_value="classic", default_enabled=True,
    description="EXPERIMENT. Which landing hero gets more parents to subscribe? classic = promise-first text hero; story_first = a 'meet the crew' story card with a 1-minute episode preview.")
opts = a.get(f"projects/{P}/features/{hero['id']}/mv-options/")
opts = opts["results"] if isinstance(opts, dict) else opts
if not find(opts, string_value="story_first"):
    a.post(f"projects/{P}/features/{hero['id']}/mv-options/", json={"feature": hero["id"], "type": "unicode",
        "string_value": "story_first", "default_percentage_allocation": 0, "key": "story_first"})
feature("alerts_signup_form", type="STANDARD", default_enabled=True,
    description="KILL SWITCH. Turn off the new-episode alerts form instantly (e.g. if the mail provider breaks).")
feature("episode_shelf_v2", type="STANDARD", default_enabled=False,
    description="GRADUAL ROLLOUT. New swipeable episode shelf, on for a percentage-split segment.")
feature("bedtime_mode", type="STANDARD", default_enabled=False,
    description="SEGMENT TARGETING. Calm low-light palette + 'wind-down' picks for visitors after 7 PM local time.")

segs = a.get(f"projects/{P}/segments/?page_size=100")["results"]
def segment(name, conditions, match="ANY"):
    s = find(segs, name=name)
    if s: return s
    return a.post(f"projects/{P}/segments/", json={"name": name, "project": P,
        "rules": [{"type": "ALL", "rules": [{"type": match, "conditions": conditions}]}]})
roll = segment("shelf_rollout_25pct", [{"operator": "PERCENTAGE_SPLIT", "property": None, "value": "25"}])
eve = segment("evening_visitors", [{"property": "local_hour", "operator": "GREATER_THAN_INCLUSIVE", "value": "19"},
                                   {"property": "local_hour", "operator": "LESS_THAN", "value": "6"}])

def override(feat_name, seg):
    f = find(feats, name=feat_name)
    existing = a.get(f"features/feature-segments/?environment={env['id']}&feature={f['id']}")
    existing = existing["results"] if isinstance(existing, dict) else existing
    if find(existing, segment=seg["id"]): return
    fsg = a.post("features/feature-segments/", json={"feature": f["id"], "segment": seg["id"], "environment": env["id"]})
    a.post("features/featurestates/", json={"feature": f["id"], "feature_segment": fsg["id"], "environment": env["id"],
        "enabled": True, "feature_state_value": {"type": "unicode", "string_value": ""}})
override("episode_shelf_v2", roll)
override("bedtime_mode", eve)

mets = a.get(f"environments/{ek}/experiment-metrics/")
mets = mets["results"] if isinstance(mets, dict) else mets
def metric(name, event, agg, desc):
    m = find(mets, name=name)
    return m or a.post(f"environments/{ek}/experiment-metrics/", json={"name": name, "description": desc,
        "aggregation": agg, "direction": "up", "definition": {"version": 1, "event": event}})
primary = metric("Parent subscribe rate", "subscribe_click", "occurrence", "PRIMARY. Parent clicked Subscribe to IRIE Kids TV.")
secondary = metric("Episode previews played", "episode_preview_play", "count", "SECONDARY. How many preview plays per parent.")
alerts = metric("Alerts sign-up rate", "alerts_signup", "occurrence", "GUARDRAIL. Parent joined new-episode alerts (Netlify page: clicked through to the grown-ups updates form).")

exps = a.get(f"environments/{ek}/experiments/")
exps = exps["results"] if isinstance(exps, dict) else exps
exp = find(exps, name="Hero: classic vs story_first")
if not exp:
    opts = a.get(f"projects/{P}/features/{hero['id']}/mv-options/")
    opts = opts["results"] if isinstance(opts, dict) else opts
    sf = find(opts, string_value="story_first")
    exp = a.post(f"environments/{ek}/experiments/", json={
        "feature": hero["id"], "name": "Hero: classic vs story_first",
        "hypothesis": "If parents first see who the characters are and a 1-minute episode preview (story_first) instead of a text promise (classic), more of them will subscribe, because parents decide on kids' content by seeing it, not by reading claims. Primary metric: Parent subscribe rate (expect increase). Guardrail: alerts sign-up should not decrease.",
        "metrics": [{"metric": primary["id"], "expected_direction": "increase"},
                    {"metric": secondary["id"], "expected_direction": "increase"},
                    {"metric": alerts["id"], "expected_direction": "not_decrease"}],
        "experiment_rollout": {"enabled": True, "rollout_percentage": 100,
            "feature_state_value": {"type": "string", "value": "classic"},
            "multivariate_feature_state_values": [{"multivariate_feature_option": sf["id"], "percentage_allocation": 50}]}})
save_env({"FS_EXPERIMENT_ID": str(exp["id"])})
print("experiment:", exp["id"], exp["status"])
