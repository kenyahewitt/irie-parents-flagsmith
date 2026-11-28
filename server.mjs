// Local server: landing page + results dashboard + same-origin proxy to Flagsmith.
// Default target is Flagsmith Cloud (FS_TARGET=cloud); FS_TARGET=local keeps the self-hosted OSS setup.
// Binds to 127.0.0.1 only. Admin and server-side keys stay in this process; the browser only gets
// the public client-side environment key (that's what it is designed for).
import express from 'express';
import { Flagsmith } from '@flagsmith/nodejs';
import { loadEnv, TARGET, FS_API, FS_EVENTS, FS_ADMIN_API } from './scripts/env.mjs';

const PORT = Number(process.env.PORT || 5180);
const env = loadEnv();
const app = express();

let token = null;
async function adminFetch(path, init = {}) {
  let auth;
  if (TARGET === 'cloud') auth = `Api-Key ${env.FS_ADMIN_API_KEY}`;
  else {
    if (!token) {
      const r = await fetch(`${FS_ADMIN_API}auth/login/`, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: env.FS_ADMIN_EMAIL, password: env.FS_ADMIN_PASSWORD }) });
      token = (await r.json()).key;
    }
    auth = `Token ${token}`;
  }
  const r = await fetch(`${FS_ADMIN_API}${path}`, { ...init, headers: { authorization: auth, 'content-type': 'application/json', ...(init.headers || {}) } });
  if (r.status === 401 && TARGET !== 'cloud') { token = null; return adminFetch(path, init); }
  return r;
}
const xbase = () => `environments/${env.FS_CLIENT_KEY}/experiments/${env.FS_EXPERIMENT_ID}/`;

app.get('/api/config', (_q, res) => res.json({ clientKey: env.FS_CLIENT_KEY, flagsApi: '/fs/api/v1/', eventsApi: '/fs/events/', target: TARGET }));

// Same-origin proxy for the browser SDK so the page works behind one domain.
async function proxy(req, res, upstream) {
  const headers = {};
  for (const h of ['content-type', 'x-environment-key', 'flagsmith-sdk-user-agent', 'accept']) if (req.headers[h]) headers[h] = req.headers[h];
  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : req.body;
  const r = await fetch(upstream, { method: req.method, headers, body });
  res.status(r.status); res.set('content-type', r.headers.get('content-type') || 'application/json');
  res.send(Buffer.from(await r.arrayBuffer()));
}
const raw = express.raw({ type: '*/*', limit: '3mb' });
app.all('/fs/api/*', raw, (req, res) => proxy(req, res, FS_API.replace(/api\/v1\/$/, '') + req.originalUrl.replace(/^\/fs\//, '')).catch((e) => res.status(502).json({ error: e.message })));
app.all('/fs/events/*', raw, (req, res) => proxy(req, res, FS_EVENTS + req.originalUrl.replace(/^\/fs\/events\//, '')).catch((e) => res.status(502).json({ error: e.message })));

// Server-side evaluation with the SERVER-SIDE environment key (same flags, evaluated in this process).
const serverSdk = env.FS_SERVER_KEY ? new Flagsmith({ environmentKey: env.FS_SERVER_KEY, apiUrl: FS_API }) : null;
app.get('/api/server-flags', async (req, res) => {
  if (!serverSdk) return res.status(503).json({ error: 'no server-side key configured' });
  const pid = String(req.query.pid || 'server-check'); const hour = Number(req.query.hour ?? 12);
  const flags = await serverSdk.getIdentityFlags(pid, { local_hour: hour });
  const out = {};
  for (const k of ['parent_hero', 'alerts_signup_form', 'episode_shelf_v2', 'bedtime_mode']) out[k] = { enabled: flags.isFeatureEnabled(k), value: flags.getFeatureValue(k) };
  res.json({ identity: pid, local_hour: hour, evaluatedWith: 'server-side key', flags: out });
});

app.get('/api/experiment', async (_q, res) => {
  try {
    const [x, ex, rs] = await Promise.all(['', 'exposures/', 'results/'].map(async (p) => {
      const r = await adminFetch(xbase() + p); return r.ok ? r.json() : { status: r.status };
    }));
    res.json({ experiment: x, exposures: ex, results: rs });
  } catch (e) { res.status(502).json({ error: e.message }); }
});
app.post('/api/refresh', async (_q, res) => {
  const out = {};
  for (const p of ['exposures/refresh/', 'results/refresh/']) out[p] = (await adminFetch(xbase() + p, { method: 'POST' })).status;
  res.json(out);
});

app.get('/api/mode', (_q, res) => res.json({ mode: process.env.DATA_MODE || 'simulated', target: TARGET }));
app.use(express.static('public'));
app.listen(PORT, '127.0.0.1', () => console.log(`Irie Parents (${TARGET}) on http://127.0.0.1:${PORT}  (dashboard: /dashboard.html)`));
