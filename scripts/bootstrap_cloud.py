"""Idempotent Flagsmith Cloud setup for 'Irie Parents' (project 56977 by default).

Creates, only if missing:
  flags     parent_hero (multivariate classic/story_first 50/50), alerts_signup_form (kill switch),
            episode_shelf_v2 (+ segment shelf_rollout_25pct, PERCENTAGE_SPLIT 25),
            bedtime_mode (+ segment evening_visitors, local_hour >= 19 OR < 6)
  overrides segment overrides in BOTH Development and Production
  metrics   subscribe_click (primary), episode_preview_play (secondary), alerts_signup (guardrail)
  experiment "Hero: classic vs story_first", 50/50, in each environment (created, NOT started)
  server key  server-side environment key for Development -> /home/box/secrets/flagsmith_cloud_server.key
Non-secret ids go to /home/box/secrets/flagsmith_cloud.env. Nothing secret is printed.
Usage: python3 scripts/bootstrap_cloud.py [--verify]
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from fs_cloud import Cloud, save_env, write_secret, SERVER_KEY_FILE

P = int(os.environ.get("FS_PROJECT_ID", "56977"))
ENV_NAMES = ["Development", "Production"]
EXP_NAME = "Hero: classic vs story_first"
HYPOTHESIS = ("If parents first see the characters and a 1-minute episode preview (story_first) instead of a "
              "text promise (classic), more of them will subscribe, because parents judge kids' content by "
              "seeing it, not by reading claims. Primary: subscribe rate (expect increase). Secondary: episode "
              "previews per parent. Guardrail: alerts sign-up rate must not decrease.")
c = Cloud()
find = lambda items, **kw: next((i for i in items if all(i.get(k) == v for k, v in kw.items())), None)

envs = {e["name"]: e for e in c.list(f"environments/?project={P}")}
for n in ENV_NAMES:
    if n not in envs: envs[n] = c.post("environments/", json={"name": n, "project": P})

# ---- flags (project-level) -------------------------------------------------
feats = c.list(f"projects/{P}/features/?page_size=100")
def feature(name, **body):
    f = find(feats, name=name)
    if f: return f, False
    f = c.post(f"projects/{P}/features/", json={"name": name, **body}); feats.append(f); return f, True

hero, _ = feature("parent_hero", type="MULTIVARIATE", initial_value="classic", default_enabled=True,
    description="EXPERIMENT. classic = promise-first text hero; story_first = Wonder Crew cards + 1-minute episode preview. 50/50.")
opts = c.list(f"projects/{P}/features/{hero['id']}/mv-options/")
sf = find(opts, string_value="story_first") or c.post(f"projects/{P}/features/{hero['id']}/mv-options/",
    json={"feature": hero["id"], "type": "unicode", "string_value": "story_first", "key": "story_first", "default_percentage_allocation": 50})
feature("alerts_signup_form", type="STANDARD", default_enabled=True,
    description="KILL SWITCH. Turn the new-episode alerts form off instantly, no redeploy.")
feature("episode_shelf_v2", type="STANDARD", default_enabled=False,
    description="GRADUAL ROLLOUT. New thumbnail episode shelf, on for segment shelf_rollout_25pct.")
feature("bedtime_mode", type="STANDARD", default_enabled=False,
    description="SEGMENT TARGETING. Calm palette + bedtime picks first for segment evening_visitors.")

# ---- segments (project-level) ----------------------------------------------
segs = c.list(f"projects/{P}/segments/?page_size=100")
def segment(name, conditions, match="ANY"):
    s = find(segs, name=name)
    if s: return s
    s = c.post(f"projects/{P}/segments/", json={"name": name, "project": P,
        "rules": [{"type": "ALL", "rules": [{"type": match, "conditions": conditions}]}]}); segs.append(s); return s
roll = segment("shelf_rollout_25pct", [{"operator": "PERCENTAGE_SPLIT", "property": None, "value": "25"}])
eve = segment("evening_visitors", [{"property": "local_hour", "operator": "GREATER_THAN_INCLUSIVE", "value": "19"},
                                   {"property": "local_hour", "operator": "LESS_THAN", "value": "6"}])

def live_states(env, f):
    """Feature states of the live version (Cloud uses v2 feature versioning)."""
    vs = [v for v in c.list(f"environments/{env['id']}/features/{f['id']}/versions/") if v.get("is_live")]
    vs.sort(key=lambda v: v.get("live_from") or "", reverse=True)
    return c.list(f"environments/{env['id']}/features/{f['id']}/versions/{vs[0]['uuid']}/featurestates/")

def seg_of(st):
    fsg = st.get("feature_segment")
    if isinstance(fsg, dict): return fsg.get("segment")
    if fsg:  # id only -> resolve
        return c.get(f"features/feature-segments/{fsg}/").get("segment")
    return None

def new_version(env, f, **body):
    return c.post(f"environments/{env['id']}/features/{f['id']}/versions/", json={"publish_immediately": True, **body})

def ensure_hero_split(env):
    """Environment default for parent_hero: enabled, 'classic', story_first at 50%."""
    st = next(s for s in live_states(env, hero) if not s.get("feature_segment") and not s.get("identity"))
    cur = find(st.get("multivariate_feature_state_values") or [], multivariate_feature_option=sf["id"])
    if cur and cur.get("percentage_allocation") == 50 and st.get("enabled"): return
    new_version(env, hero, description="bootstrap_cloud: 50/50 split", feature_states_to_update=[{"id": st["id"], "enabled": True,
        "feature_state_value": {"type": "unicode", "string_value": "classic"},
        "multivariate_feature_state_values": [{"multivariate_feature_option": sf["id"], "percentage_allocation": 50}]}])

def override(env, feat_name, seg):
    f = find(feats, name=feat_name)
    if any(seg_of(s) == seg["id"] for s in live_states(env, f) if s.get("feature_segment")): return
    new_version(env, f, description=f"bootstrap_cloud: override for {seg['name']}", feature_states_to_create=[{
        "enabled": True, "feature_segment": {"segment": seg["id"]},
        "feature_state_value": {"type": "unicode", "string_value": ""}}])

def experimentation(env):
    ek = env["api_key"]
    wh = c.list(f"environments/{ek}/warehouse-connections/")
    if not wh:
        wh = [c.post(f"environments/{ek}/warehouse-connections/", json={"warehouse_type": "flagsmith", "name": "Flagsmith"})]
    mets = c.list(f"environments/{ek}/experiment-metrics/")
    def metric(name, event, agg, desc):
        return find(mets, name=name) or c.post(f"environments/{ek}/experiment-metrics/", json={"name": name,
            "description": desc, "aggregation": agg, "direction": "up", "definition": {"version": 1, "event": event}})
    m1 = metric("Parent subscribe rate", "subscribe_click", "occurrence", "PRIMARY. Parent clicked Subscribe.")
    m2 = metric("Episode previews played", "episode_preview_play", "count", "SECONDARY. Preview plays per parent.")
    m3 = metric("Alerts sign-up rate", "alerts_signup", "occurrence", "GUARDRAIL. Parent signed up for new-episode alerts.")
    exps = c.list(f"environments/{ek}/experiments/")
    x = find(exps, name=EXP_NAME) or c.post(f"environments/{ek}/experiments/", json={
        "feature": hero["id"], "name": EXP_NAME, "hypothesis": HYPOTHESIS,
        "metrics": [{"metric": m1["id"], "expected_direction": "increase"},
                    {"metric": m2["id"], "expected_direction": "increase"},
                    {"metric": m3["id"], "expected_direction": "not_decrease"}],
        "experiment_rollout": {"enabled": True, "rollout_percentage": 100,
            "feature_state_value": {"type": "string", "value": "classic"},
            "multivariate_feature_state_values": [{"multivariate_feature_option": sf["id"], "percentage_allocation": 50}]}})
    return wh[0], [m1, m2, m3], x

out = {}
for n in ENV_NAMES:
    env = envs[n]
    ensure_hero_split(env)
    override(env, "episode_shelf_v2", roll)
    override(env, "bedtime_mode", eve)
    try:
        wh, mets, x = experimentation(env)
        out[n] = {"warehouse": wh["warehouse_type"], "metrics": [m["id"] for m in mets], "experiment": (x["id"], x["status"])}
        save_env({f"FS_{n.upper()}_EXPERIMENT_ID": str(x["id"])})
    except RuntimeError as err:
        out[n] = {"experimentation_error": str(err)[:300]}
    save_env({f"FS_{n.upper()}_ENV_ID": str(env["id"]), f"FS_{n.upper()}_CLIENT_KEY": env["api_key"]})

from fs_cloud import load_env
save_env({"FS_PROJECT_ID": str(P), "FS_CLIENT_KEY": envs["Development"]["api_key"], "FS_ENV_ID": str(envs["Development"]["id"]),
          "FS_EXPERIMENT_ID": load_env().get("FS_DEVELOPMENT_EXPERIMENT_ID", "")})

# server-side key for Development (stored, never printed)
if not os.path.exists(SERVER_KEY_FILE):
    dk = envs["Development"]["api_key"]
    keys = c.list(f"environments/{dk}/api-keys/")
    sk = find(keys, name="irie-parents-server")
    if sk is None:
        sk = c.post(f"environments/{dk}/api-keys/", json={"name": "irie-parents-server"})
    if sk.get("key"): write_secret(SERVER_KEY_FILE, sk["key"])

print(json.dumps({"project": P, "envs": {n: envs[n]["id"] for n in ENV_NAMES},
    "flags": sorted(f["name"] for f in feats), "segments": sorted(s["name"] for s in segs), "experimentation": out}, indent=1))
