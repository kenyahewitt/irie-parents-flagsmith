// Loads Flagsmith settings without printing them.
// FS_TARGET=cloud (default) -> Flagsmith Cloud: ids/client key from /home/box/secrets/flagsmith_cloud.env,
//   server-side key from flagsmith_cloud_server.key, admin API key from flagsmith_cloud_admin.key.
// FS_TARGET=local -> the original self-hosted setup (/home/box/secrets/flagsmith.env, 127.0.0.1:8010).
import fs from 'node:fs';
export const TARGET = process.env.FS_TARGET || 'cloud';
const S = '/home/box/secrets';
export const SECRETS = TARGET === 'cloud' ? `${S}/flagsmith_cloud.env` : `${S}/flagsmith.env`;
const readKV = (p) => Object.fromEntries(fs.readFileSync(p, 'utf8').split('\n')
  .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]).filter(([k]) => k));
const readOne = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim() : undefined);
export function loadEnv() {
  const env = readKV(SECRETS);
  if (TARGET === 'cloud') {
    env.FS_SERVER_KEY = readOne(process.env.FS_CLOUD_SERVER_KEY_FILE || `${S}/flagsmith_cloud_server.key`);
    env.FS_ADMIN_API_KEY = readOne(process.env.FS_CLOUD_ADMIN_KEY_FILE || `${S}/flagsmith_cloud_admin.key`);
  }
  return env;
}
export const FS_ADMIN_API = process.env.FS_ADMIN_API || (TARGET === 'cloud' ? 'https://api.flagsmith.com/api/v1/' : 'http://127.0.0.1:8010/api/v1/');
export const FS_API = process.env.FS_API || (TARGET === 'cloud' ? 'https://edge.api.flagsmith.com/api/v1/' : 'http://127.0.0.1:8010/api/v1/');
export const FS_EVENTS = process.env.FS_EVENTS || (TARGET === 'cloud' ? 'https://events.api.flagsmith.com/' : 'http://127.0.0.1:8010/api/');
