"""Tiny admin client for the local self-hosted Flagsmith API (never prints secrets)."""
import os, json, requests
API = os.environ.get("FS_API", "http://127.0.0.1:8010/api/v1")
SECRETS = "/home/box/secrets/flagsmith.env"

def load_env(path=SECRETS):
    env = {}
    if os.path.exists(path):
        for line in open(path):
            if "=" in line and not line.startswith("#"):
                k, v = line.strip().split("=", 1); env[k] = v
    return env

def save_env(updates, path=SECRETS):
    env = load_env(path); env.update(updates)
    old = os.umask(0o077)
    with open(path, "w") as f:
        for k, v in env.items(): f.write(f"{k}={v}\n")
    os.umask(old); os.chmod(path, 0o600)

class Admin:
    def __init__(self):
        e = load_env(); self.s = requests.Session()
        if os.environ.get("FS_ADMIN_TOKEN_VAR"):
            # Flagsmith Cloud: Organisation Admin API key read from the secrets file
            # under the variable named by FS_ADMIN_TOKEN_VAR (e.g. FS_CLOUD_ADMIN_TOKEN). Never printed.
            self.s.headers["Authorization"] = f"Api-Key {e[os.environ['FS_ADMIN_TOKEN_VAR']]}"
            return
        r = self.s.post(f"{API}/auth/login/", json={"email": e["FS_ADMIN_EMAIL"], "password": e["FS_ADMIN_PASSWORD"]})
        if r.status_code >= 400:
            r2 = self.s.post(f"{API}/auth/users/", json={"email": e["FS_ADMIN_EMAIL"], "password": e["FS_ADMIN_PASSWORD"],
                 "re_password": e["FS_ADMIN_PASSWORD"], "first_name": "Devon", "last_name": "Local", "sign_up_type": "NO_INVITE"})
            if r2.status_code >= 400: raise SystemExit(f"signup failed {r2.status_code}: {r2.text[:300]}")
            r = self.s.post(f"{API}/auth/login/", json={"email": e["FS_ADMIN_EMAIL"], "password": e["FS_ADMIN_PASSWORD"]})
        r.raise_for_status()
        self.s.headers["Authorization"] = f"Token {r.json()['key']}"
    def req(self, method, path, **kw):
        r = self.s.request(method, f"{API}/{path.lstrip('/')}", **kw)
        if r.status_code >= 400:
            import re; safe = re.sub(r"environments/[^/]+/", "environments/<env>/", path)
            raise SystemExit(f"{method} {safe} -> {r.status_code}: {r.text[:600]}")
        return r.json() if r.content else None
    get = lambda self, p, **k: self.req("GET", p, **k)
    post = lambda self, p, **k: self.req("POST", p, **k)
    put = lambda self, p, **k: self.req("PUT", p, **k)
    patch = lambda self, p, **k: self.req("PATCH", p, **k)
