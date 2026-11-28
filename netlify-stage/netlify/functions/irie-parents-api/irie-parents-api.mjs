// IRIE Parents (Toggle Wars) API: Netlify Function v2, zero dependencies.
// The browser never sees a Flagsmith key, the Flagsmith URL, or the admin API.
//
//   POST /api/irie-parents/flags  {pid, hour}   -> {hero, updates, shelfV2, bedtime}
//        Evaluates flags server-side for a TRANSIENT identity (not stored in Flagsmith)
//        and records the experiment exposure for parent_hero.
//   POST /api/irie-parents/track  {pid, event}  -> 204
//        Records one allow-listed conversion event.
//
// Env (Netlify site settings, never in the repo):
//   FLAGSMITH_SERVER_KEY   server-side environment key (required)
//   FLAGSMITH_API_URL      default https://edge.api.flagsmith.com/api/v1/
//   FLAGSMITH_EVENTS_URL   default https://events.api.flagsmith.com/
//   IRIE_PARENTS_ENABLED   "true" to serve live flags; anything else = safe defaults, no tracking

const API = (process.env.FLAGSMITH_API_URL || 'https://edge.api.flagsmith.com/api/v1/').replace(/\/?$/, '/');
const EVENTS = (process.env.FLAGSMITH_EVENTS_URL || 'https://events.api.flagsmith.com/').replace(/\/?$/, '/') + 'v1/events';
const KEY = process.env.FLAGSMITH_SERVER_KEY || '';
const ENABLED = process.env.IRIE_PARENTS_ENABLED === 'true';
const ALLOWED_EVENTS = new Set(['subscribe_click', 'episode_preview_play', 'alerts_signup']);
const PID = /^[a-f0-9-]{36}$/; // crypto.randomUUID() made in the page, per visit, never stored
const DEFAULTS = { hero: 'classic', updates: true, shelfV2: false, bedtime: false, live: false };
const SDK_UA = 'irie-parents-netlify/1.0';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function fsFetch(url, body, ms = 2500) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { method: 'POST', signal: ctl.signal, body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-environment-key': KEY, 'flagsmith-sdk-user-agent': SDK_UA } });
  } finally { clearTimeout(t); }
}
const sendEvents = (events) => fsFetch(EVENTS, { events: events.map((e) => ({
  feature_name: null, value: null, traits: null, ...e, metadata: { ...(e.metadata || {}), sdk_version: SDK_UA }, timestamp: Date.now() })) });

async function readBody(req) {
  const text = await req.text();
  if (text.length > 512) throw new Error('too large');
  return JSON.parse(text || '{}');
}

async function flags(req) {
  const { pid, hour } = await readBody(req);
  if (!ENABLED || !KEY || !PID.test(String(pid))) return json(DEFAULTS);
  const h = Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 12;
  try {
    const r = await fsFetch(API + 'identities/', { identifier: pid, transient: true,
      traits: [{ trait_key: 'local_hour', trait_value: h, transient: true }] });
    if (!r.ok) return json(DEFAULTS);
    const byName = Object.fromEntries((await r.json()).flags.map((f) => [f.feature.name, f]));
    const hero = byName.parent_hero;
    const out = {
      hero: hero?.enabled && hero.feature_state_value === 'story_first' ? 'story_first' : 'classic',
      updates: byName.alerts_signup_form ? !!byName.alerts_signup_form.enabled : true,
      shelfV2: !!byName.episode_shelf_v2?.enabled,
      bedtime: !!byName.bedtime_mode?.enabled,
      live: true,
    };
    const exp = hero?.metadata?.experiment;
    if (hero?.enabled && exp?.in_experiment && hero.variant) {
      // Exposure is recorded here, where the variant is chosen for this visit's render.
      await sendEvents([{ event: '$flag_exposure', feature_name: 'parent_hero', identifier: pid,
        value: hero.variant, metadata: { experiment_id: exp.id } }]).catch(() => {});
    }
    return json(out);
  } catch {
    return json(DEFAULTS); // Flagsmith down => classic page, no exposure, nothing breaks
  }
}

async function track(req) {
  const { pid, event } = await readBody(req);
  if (!ENABLED || !KEY) return new Response(null, { status: 204 });
  if (!PID.test(String(pid)) || !ALLOWED_EVENTS.has(event)) return json({ error: 'bad request' }, 400);
  await sendEvents([{ event, identifier: pid }]).catch(() => {});
  return new Response(null, { status: 204 });
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    const path = new URL(req.url).pathname;
    if (path.endsWith('/flags')) return await flags(req);
    if (path.endsWith('/track')) return await track(req);
    return json({ error: 'not found' }, 404);
  } catch {
    return json({ error: 'bad request' }, 400);
  }
};

export const config = {
  path: ['/api/irie-parents/flags', '/api/irie-parents/track'],
  method: 'POST',
  // Abuse guard: Netlify code-based rate limiting (all plans). 60 requests/min per visitor IP.
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
