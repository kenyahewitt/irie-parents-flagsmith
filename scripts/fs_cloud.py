"""Flagsmith Cloud admin client. Reads the Organisation Admin API key from a mode-600 file.
Never prints keys; error messages mask environment keys in paths."""
import os, re, requests

API = os.environ.get("FS_CLOUD_API", "https://api.flagsmith.com/api/v1")
ADMIN_KEY_FILE = os.environ.get("FS_CLOUD_ADMIN_KEY_FILE", "/home/box/secrets/flagsmith_cloud_admin.key")
SERVER_KEY_FILE = os.environ.get("FS_CLOUD_SERVER_KEY_FILE", "/home/box/secrets/flagsmith_cloud_server.key")
CLOUD_ENV_FILE = os.environ.get("FS_CLOUD_ENV_FILE", "/home/box/secrets/flagsmith_cloud.env")

def _read(path):
    with open(path) as f: return f.read().strip()

def load_env(path=CLOUD_ENV_FILE):
    env = {}
    if os.path.exists(path):
        for line in open(path):
            if "=" in line and not line.startswith("#"):
                k, v = line.strip().split("=", 1); env[k] = v
    return env

def save_env(updates, path=CLOUD_ENV_FILE):
    env = load_env(path); env.update(updates)
    old = os.umask(0o077)
    with open(path, "w") as f:
        for k, v in env.items(): f.write(f"{k}={v}\n")
    os.umask(old); os.chmod(path, 0o600)

def write_secret(path, value):
    old = os.umask(0o077)
    with open(path, "w") as f: f.write(value + "\n")
    os.umask(old); os.chmod(path, 0o600)

class Cloud:
    def __init__(self):
        self.s = requests.Session()
        self.s.headers["Authorization"] = f"Api-Key {_read(ADMIN_KEY_FILE)}"
    def req(self, method, path, **kw):
        r = self.s.request(method, f"{API}/{path.lstrip('/')}", timeout=60, **kw)
        if r.status_code >= 400:
            safe = re.sub(r"environments/[^/]+/", "environments/<env>/", path)
            raise RuntimeError(f"{method} {safe} -> {r.status_code}: {r.text[:600]}")
        return r.json() if r.content else None
    def list(self, path):
        d = self.req("GET", path)
        return d["results"] if isinstance(d, dict) and "results" in d else d
    get = lambda self, p, **k: self.req("GET", p, **k)
    post = lambda self, p, **k: self.req("POST", p, **k)
    put = lambda self, p, **k: self.req("PUT", p, **k)
    patch = lambda self, p, **k: self.req("PATCH", p, **k)
