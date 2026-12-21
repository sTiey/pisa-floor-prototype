/*
 * What the dev server lets through, before anything else answers (real use on a shared Wi-Fi with no sign-in
 * until Pisa's; code review 2026-12-14 C1):
 * - the database, the uploads folder's source, the plan workspace and the docs are never served (only /uploads/*);
 * - a phone on the Wi-Fi gets the customer app, the shop list, catalogues and pictures; the back office
 *   (and choosing who to act as) only on the machine running it, unless BACKOFFICE_LAN=1;
 * - a write comes from this site (not another page in the same browser, not a rebound host name) and says
 *   what it sends (JSON, or a JPEG picture).
 */

export interface GuardReq {
  method: string;
  path: string;
  /** The client's address. */
  remote: string;
  headers: Record<string, string | undefined>;
  /** BACKOFFICE_LAN=1: the back office for the whole Wi-Fi too. */
  allowLan: boolean;
}

const NEVER = ['/data/', '/.superpowers/', '/docs/', '/server/', '/scripts/', '/mat/', '/node_modules/.vite-temp/'];
const NEVER_FILES = ['/claude.md', '/backlog.md', '/.env', '/.env.local'];
const BACK_OFFICE = ['/admin', '/admin/', '/admin.html', '/api/people', '/api/me'];
const BACK_OFFICE_UNDER = ['/src/admin/', '/api/admin/', '/api/sp/'];
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const hostName = (host: string | undefined) => (host ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
/** A host this machine answers to: its loopback names or an IP address (never a name that could rebind to it). */
const ownHost = (host: string | undefined) => {
  const h = hostName(host);
  return h === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h === '::1' || h.includes(':');
};

export function guard(r: GuardReq): { status: number; body: string } | null {
  let path = r.path.split('?')[0];
  try {
    // read the path the way the server's router will (server/api.ts: new URL): `/api/./sp`, `%2e`, `..` and `\` all
    // name the same route, and must meet the same rule (review 2026-12-21)
    path = decodeURIComponent(new URL(`http://x${path.startsWith('/') ? '' : '/'}${path}`).pathname).replace(/\/{2,}/g, '/');
  } catch {
    return { status: 400, body: 'bad path' };
  }
  const low = path.toLowerCase();
  // also through /@fs/<absolute path>, which serves any file under the project
  if (NEVER.some((p) => low.startsWith(p) || (low.startsWith('/@fs/') && low.includes(p))) || NEVER_FILES.some((f) => low === f || low.endsWith(f)))
    return { status: 404, body: 'not found' };

  const backOffice = BACK_OFFICE.includes(low) || low.startsWith('/admin?') || BACK_OFFICE_UNDER.some((p) => low.startsWith(p));
  if (backOffice && !LOOPBACK.has(r.remote) && !r.allowLan) return { status: 403, body: 'the back office opens only on the machine running it' };

  const write = !['GET', 'HEAD', 'OPTIONS'].includes(r.method.toUpperCase());
  if (write && low.startsWith('/api/')) {
    const h = r.headers;
    if (!ownHost(h.host)) return { status: 403, body: 'host' };
    if (h['sec-fetch-site'] && !['same-origin', 'none'].includes(h['sec-fetch-site'])) return { status: 403, body: 'cross-site' };
    if (h.origin) {
      let from = '';
      try {
        from = new URL(h.origin).host;
      } catch {
        /* "null" or junk: not this site */
      }
      if (hostName(from) !== hostName(h.host)) return { status: 403, body: 'origin' };
    }
    const type = (h['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    if (r.method.toUpperCase() !== 'DELETE' && type !== 'application/json' && type !== 'image/jpeg') return { status: 415, body: 'send JSON or a JPEG' };
  }
  return null;
}
