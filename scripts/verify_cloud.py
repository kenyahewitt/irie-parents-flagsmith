"""Read-only verification of the Flagsmith Cloud setup (prints names/ids/states, never keys)."""
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from fs_cloud import Cloud, load_env
c = Cloud(); P = int(os.environ.get("FS_PROJECT_ID", "56977"))
find = lambda items, **kw: next((i for i in items if all(i.get(k) == v for k, v in kw.items())), None)
feats = {f["name"]: f for f in c.list(f"projects/{P}/features/?page_size=100")}
segs = {s["id"]: s for s in c.list(f"projects/{P}/segments/?page_size=100")}
report = {"flags": {n: f["type"] for n, f in feats.items()}, "segments": {}}
for s in segs.values():
    d = c.get(f"projects/{P}/segments/{s['id']}/")
    conds = [cd for r in d["rules"] for rr in r.get("rules", []) for cd in rr.get("conditions", [])]
    report["segments"][s["name"]] = [(cd.get("property"), cd["operator"], cd["value"]) for cd in conds]
for env in c.list(f"environments/?project={P}"):
    er = report.setdefault(env["name"], {})
    for n, f in feats.items():
        vs = [v for v in c.list(f"environments/{env['id']}/features/{f['id']}/versions/") if v.get("is_live")]
        vs.sort(key=lambda v: v.get("live_from") or "", reverse=True)
        sts = c.list(f"environments/{env['id']}/features/{f['id']}/versions/{vs[0]['uuid']}/featurestates/")
        row = {}
        for st in sts:
            fsg = st.get("feature_segment")
            segid = (fsg.get("segment") if isinstance(fsg, dict) else (c.get(f"features/feature-segments/{fsg}/")["segment"] if fsg else None))
            key = (f"segment:{segs[segid]['name']}" if segid in segs else f"segment:#{segid} (hidden, experiment-managed)") if segid else "default"
            row[key] = {"enabled": st["enabled"], "value": st["feature_state_value"].get("string_value"),
                        **({"mv": [m["percentage_allocation"] for m in st["multivariate_feature_state_values"]]} if st.get("multivariate_feature_state_values") else {})}
        er[n] = row
    ek = env["api_key"]
    for x in c.list(f"environments/{ek}/experiments/"):
        d = c.get(f"environments/{ek}/experiments/{x['id']}/")
        er["experiment"] = {k: d.get(k) for k in ("id", "name", "status", "started_at")}
        er["experiment"]["metrics"] = [(m.get("metric_name"), m.get("expected_direction"), m.get("role") or m.get("is_primary")) for m in d.get("metrics", [])]
        er["experiment"]["rollout"] = d.get("experiment_rollout") or d.get("rollout")
    er["warehouse"] = [(w["warehouse_type"], w["status"], w["total_events_received"]) for w in c.list(f"environments/{ek}/warehouse-connections/")]
print(json.dumps(report, indent=1, default=str))
print("server key file present:", os.path.exists("/home/box/secrets/flagsmith_cloud_server.key"))
