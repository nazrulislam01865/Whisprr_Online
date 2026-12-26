// Stand-in for the Whisprr service: SMS codes, one-time tickets, identity for the login server.
// Throwaway prototype code. State is in memory, SMS is simulated and /test routes are unprotected.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createHmac, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import Provider from 'oidc-provider';

const cfg = JSON.parse(readFileSync(process.env.RUN_CONFIG!, 'utf8'));
const CODE_MS = 5 * 60_000, TICKET_MS = 60_000, MAX_TRIES = 5;
let offset = 0;
const now = () => Date.now() + offset;
const token = () => randomBytes(32).toString('base64url');
const hash = (v: string) => createHash('sha256').update(v).digest('hex');
const phoneId = (p: string) => createHmac('sha256', cfg.phoneKey).update(p).digest('hex');

type Code = { code: string; expires: number; tries: number };
type Ticket = { account: string; challenge: string; client: string; expires: number };
const codes = new Map<string, Code>();
const tickets = new Map<string, Ticket>();
const accounts = new Map<string, string>(); // keyed phone code -> permanent random account ID
const outbox = new Map<string, string>();   // simulated SMS

const log = (event: string, extra = {}) => console.log(JSON.stringify({ event, ...extra }));
const newAccountId = () => 'u' + Array.from(randomBytes(12), (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

class Refused extends Error {
  status: number; code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}

// --- Login server admin API ---
const MAS = 'http://localhost:8081';
let admin = { token: '', expires: 0 };
async function adminApi(method: string, path: string, body?: unknown) {
  if (admin.expires < Date.now()) {
    const r = await fetch(MAS + '/oauth2/token', { method: 'POST',
      headers: { authorization: 'Basic ' + Buffer.from(`${cfg.ids.admin}:${cfg.adminSecret}`).toString('base64') },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'urn:mas:admin' }) });
    if (!r.ok) throw new Error('admin token ' + r.status);
    const j: any = await r.json();
    admin = { token: j.access_token, expires: Date.now() + (j.expires_in - 30) * 1000 };
  }
  const r = await fetch(MAS + '/api/admin/v1' + path, { method, headers: { authorization: 'Bearer ' + admin.token, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`admin ${method} ${r.status}`);
  return (await r.json()) as any;
}
async function userId(account: string) {
  return (await adminApi('GET', '/users/by-username/' + account))?.data.id ?? null;
}
async function endPhoneSessions(account: string, keepDevice?: string) {
  const id = await userId(account);
  if (!id) return 0;
  const list = await adminApi('GET', `/oauth2-sessions?filter[user]=${id}&filter[client]=${cfg.ids.android}&filter[status]=active&page[first]=100`);
  let ended = 0;
  for (const x of list.data) {
    if (keepDevice && x.attributes.scope.split(' ').some((v: string) => v.endsWith(':device:' + keepDevice))) continue;
    await adminApi('POST', `/oauth2-sessions/${x.id}/finish`); ended++;
  }
  return ended;
}
async function endBrowserSessions(account: string) {
  const id = await userId(account);
  const list = await adminApi('GET', `/user-sessions?filter[user]=${id}&filter[status]=active&page[first]=100`);
  for (const x of list.data) await adminApi('POST', `/user-sessions/${x.id}/finish`);
  return list.data.length;
}

// --- Phone codes and tickets ---
function requestCode(phone: string) {
  if (!/^\+8801[3-9]\d{8}$/.test(phone)) throw new Refused(400, 'invalid_number');
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  codes.set(phoneId(phone), { code: hash(code), expires: now() + CODE_MS, tries: 0 });
  outbox.set(phone, code);
  log('code_sent');
}
function verify(phone: string, code: string, challenge: string, client: string) {
  if (!/^[\w-]{43}$/.test(challenge ?? '')) throw new Refused(400, 'invalid_challenge');
  const id = phoneId(phone), entry = codes.get(id);
  if (!entry || entry.expires < now()) { codes.delete(id); throw new Refused(400, 'code_expired'); }
  if (entry.tries >= MAX_TRIES) throw new Refused(429, 'too_many_attempts');
  entry.tries++;
  if (!timingSafeEqual(Buffer.from(hash(String(code))), Buffer.from(entry.code))) throw new Refused(400, 'wrong_code');
  codes.delete(id);
  if (!accounts.has(id)) accounts.set(id, newAccountId());
  const ticket = token();
  tickets.set(hash(ticket), { account: accounts.get(id)!, challenge, client, expires: now() + TICKET_MS });
  return ticket;
}
function redeem(ticket: string, challenge: string, client: string) {
  const id = hash(ticket ?? ''), t = tickets.get(id);
  tickets.delete(id);
  if (!t) throw new Refused(400, 'ticket_unknown');
  if (t.expires < now()) throw new Refused(400, 'ticket_expired');
  if (t.challenge !== challenge || t.client !== client) throw new Refused(400, 'ticket_other_client');
  return t;
}

// --- Identity provider used only by the login server ---
const provider = new Provider('http://localhost:9000', {
  clients: [{ client_id: 'mas', client_secret: cfg.upstreamSecret, redirect_uris: [`http://localhost:8080/upstream/callback/${cfg.ids.provider}`],
    grant_types: ['authorization_code'], response_types: ['code'], token_endpoint_auth_method: 'client_secret_basic' }],
  jwks: { keys: [{ ...cfg.jwk, use: 'sig', alg: 'RS256', kid: 'identity' }] },
  cookies: { keys: [cfg.cookieKey] },
  extraParams: ['wh_ticket', 'wh_client', 'wh_challenge'],
  features: { devInteractions: { enabled: false } },
  interactions: { url: (_c: any, i: any) => '/interaction/' + i.uid },
  findAccount: (_c: any, sub: string) => ({ accountId: sub, claims: () => ({ sub }) }),
  async loadExistingGrant(ctx: any) {
    const g = new ctx.oidc.provider.Grant({ clientId: ctx.oidc.client.clientId, accountId: ctx.oidc.session.accountId });
    g.addOIDCScope('openid'); await g.save(); return g;
  },
});
async function interaction(req: IncomingMessage, res: ServerResponse) {
  const { params } = await provider.interactionDetails(req, res);
  if (!params.wh_ticket) { // approving a browser, not signing in a phone
    return provider.interactionFinished(req, res, { login: { accountId: linkSignIn(req), remember: false } }, { mergeWithLastSubmission: false });
  }
  const t = redeem(params.wh_ticket as string, params.wh_challenge as string, params.wh_client as string);
  // Server-enforced: the old phone is signed out before the new one gets a session.
  if (t.client === cfg.ids.android) {
    await keepOldCopy(t.account); // before the new phone can touch anything
    log('old_phone_sessions_ended', { count: await endPhoneSessions(t.account) });
  }
  await provider.interactionFinished(req, res, { login: { accountId: t.account, remember: false } }, { mergeWithLastSubmission: false });
}

// --- Linked browsers ---
// The phone approves one exact code. Its ticket opens the login server's approval page in the phone's browser
// without another SMS code, and is useless for any other code, account or browser.
const MAX_BROWSERS = 4;
type Link = { account: string; code: string; expires: number; stage: 'ticket' | 'open' | 'signed_in' | 'confirmed' };
const links = new Map<string, Link>();
const plain = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
const cookie = (req: IncomingMessage) => links.get(hash(/(?:^|;\s*)wh_link=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1] ?? ''));
async function phoneOf(req: IncomingMessage) {
  const r = await fetch('http://localhost:8008/_matrix/client/v3/account/whoami', { headers: { authorization: req.headers.authorization ?? '' } });
  if (!r.ok) throw new Refused(401, 'not_signed_in');
  const me: any = await r.json(), account = me.user_id.slice(1).split(':')[0];
  const phones = await sessions(account, cfg.ids.android);
  if (!phones.some((x: any) => x.attributes.scope.split(' ').some((v: string) => v.endsWith(':device:' + me.device_id)))) throw new Refused(403, 'phone_only');
  return account;
}
async function sessions(account: string, client: string) {
  return (await adminApi('GET', `/oauth2-sessions?filter[user]=${await userId(account)}&filter[client]=${client}&filter[status]=active&page[first]=100`)).data;
}
async function approveLink(account: string, uri: string) {
  const u = new URL(uri), code = plain(u.searchParams.get('code') ?? '');
  if (u.origin !== 'http://localhost:8080' || u.pathname !== '/link' || !code) throw new Refused(400, 'invalid_address');
  const waiting = [...links.values()].filter((l) => l.account === account && l.code !== code && l.stage !== 'ticket' && l.expires > now()).length;
  const linked = (await sessions(account, cfg.ids.web)).length;
  if (linked + waiting >= MAX_BROWSERS) throw new Refused(409, 'too_many_browsers');
  const ticket = token();
  links.set(hash(ticket), { account, code, expires: now() + TICKET_MS, stage: 'ticket' });
  return `http://localhost:9000/v1/links/open?ticket=${ticket}`;
}
function openLink(ticket: string, res: ServerResponse) {
  const l = links.get(hash(ticket)); links.delete(hash(ticket));
  if (!l || l.stage !== 'ticket' || l.expires < now()) throw new Refused(400, 'ticket_unknown');
  const c = token(); links.set(hash(c), { ...l, stage: 'open' });
  res.writeHead(303, { 'set-cookie': `wh_link=${c}; HttpOnly; SameSite=Lax; Path=/; Max-Age=60`, location: 'http://localhost:8080/link?code=' + l.code }).end();
}
function linkSignIn(req: IncomingMessage) {
  const l = cookie(req);
  if (!l || l.stage !== 'open' || l.expires < now()) throw new Refused(400, 'ticket_unknown');
  l.stage = 'signed_in';
  return l.account;
}
function linkConfirmed(req: IncomingMessage, code: string) {
  const l = cookie(req);
  if (!l || l.stage !== 'signed_in' || l.expires < now() || l.code !== plain(code)) throw new Refused(403, 'not_confirmed');
  l.stage = 'confirmed';
}

// --- Recovery ---
// Before a new phone gets a session, the service sets aside the locked key copy for 30 days (D-28).
// Everything in it is encrypted: only the recovery key opens it. Whoever holds the new phone cannot delete it.
const KEEP_MS = 30 * 86_400_000, FRESH_MS = 10 * 60_000, HS = 'http://localhost:8008';
type Kept = { version: string; etag: string; master: string; expires: number; keyId: string; key: unknown; secret: unknown; rooms: unknown };
const kept = new Map<string, Kept[]>();
const freshSignIn = new Map<string, { device: string; until: number }>();
// Acts as one user, or as an administrator of the message server, for a moment.
async function asUser<T>(id: string, scope: string, work: (get: (method: string, path: string, body?: unknown) => Promise<any>) => Promise<T>) {
  const p = (await adminApi('POST', '/personal-sessions', { actor_user_id: id, human_name: 'recovery', scope, expires_in: 60 })).data;
  try {
    return await work(async (method, path, body) => {
      const r = await fetch(HS + path, { method, headers: { authorization: 'Bearer ' + p.attributes.access_token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`message server ${method} ${r.status}`);
      return r.json();
    });
  } finally { await adminApi('POST', `/personal-sessions/${p.id}/revoke`); }
}
const masterKey = (q: any, user: string) => Object.values(q?.master_keys?.[user]?.keys ?? {})[0] as string | undefined;
async function keepOldCopy(account: string) {
  const id = await userId(account), user = `@${account}:whisprr.test`, data = `/_matrix/client/v3/user/${encodeURIComponent(user)}/account_data/`;
  if (!id) return;
  await asUser(id, 'urn:matrix:client:api:*', async (get) => {
    const version = await get('GET', '/_matrix/client/v3/room_keys/version'), keyId = (await get('GET', data + 'm.secret_storage.default_key'))?.key;
    if (!version || !keyId) return; // recovery is off: nobody could open the copy
    const list = (kept.get(account) ?? []).filter((k) => k.expires > now());
    if (list.some((k) => k.version === version.version && k.etag === version.etag && k.keyId === keyId)) return;
    const [key, secret, keys, who] = [await get('GET', data + 'm.secret_storage.key.' + keyId), await get('GET', data + 'm.megolm_backup.v1'), await get('GET', '/_matrix/client/v3/room_keys/keys?version=' + version.version), await get('POST', '/_matrix/client/v3/keys/query', { device_keys: { [user]: [] } })];
    kept.set(account, [...list, { version: version.version, etag: version.etag, master: masterKey(who, user)!, expires: now() + KEEP_MS, keyId, key, secret, rooms: keys.rooms }]);
    log('old_key_copy_kept', { count: version.count });
  });
}
async function startFresh(account: string, device: string) {
  const f = freshSignIn.get(account);
  if (!f || f.device !== device || f.until < now()) throw new Refused(403, 'sign_in_again');
  freshSignIn.delete(account);
  const id = await userId(account);
  await asUser(id, 'urn:matrix:client:api:* urn:synapse:admin:*', (get) => get('POST', `/_synapse/admin/v1/users/${encodeURIComponent(`@${account}:whisprr.test`)}/_allow_cross_signing_replacement_without_uia`));
  // Browsers signed by the old identity can no longer be trusted by anyone.
  const old = await sessions(account, cfg.ids.web);
  for (const x of old) await adminApi('POST', `/oauth2-sessions/${x.id}/finish`);
  return { browsersSignedOut: old.length };
}
// After the recovery key is replaced or turned off, kept copies that the old key could open must go too.
// Only a phone signed by the same identity may ask, which someone without the recovery key cannot be.
async function forgetOldCopies(account: string, device: string, auth: string) {
  const user = `@${account}:whisprr.test`;
  const r = await fetch(HS + '/_matrix/client/v3/keys/query', { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify({ device_keys: { [user]: [] } }) });
  const q: any = await r.json(), self = Object.keys(q.self_signing_keys?.[user]?.keys ?? {})[0];
  if (!self || !q.device_keys?.[user]?.[device]?.signatures?.[user]?.[self]) throw new Refused(403, 'not_signed_by_owner');
  const all = kept.get(account) ?? [], rest = all.filter((k) => k.master !== masterKey(q, user));
  kept.set(account, rest);
  return { forgotten: all.length - rest.length };
}

async function body(req: IncomingMessage) {
  let b = ''; for await (const c of req) { b += c; if (b.length > 10_000) throw new Refused(413, 'too_large'); }
  return b ? JSON.parse(b) : {};
}
const oidc = provider.callback();
createServer(async (req, res) => {
  const url = new URL(req.url!, 'http://localhost:9000');
  const json = (status: number, v: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
  try {
    if (url.pathname.startsWith('/interaction/')) return await interaction(req, res);
    if (req.method === 'POST' && url.pathname === '/v1/registration/code') { requestCode((await body(req)).phone); return json(200, {}); }
    if (req.method === 'POST' && url.pathname === '/v1/registration/verify') {
      const b = await body(req);
      return json(200, { ticket: verify(b.phone, b.code, b.challenge, b.testWebClient ? cfg.ids.web : cfg.ids.android) });
    }
    if (req.method === 'POST' && url.pathname === '/v1/registration/complete') {
      // The app calls this after login. It closes the browser session and settles races.
      const r = await fetch('http://localhost:8008/_matrix/client/v3/account/whoami', { headers: { authorization: req.headers.authorization ?? '' } });
      if (!r.ok) throw new Refused(401, 'not_signed_in');
      const me: any = await r.json(), account = me.user_id.slice(1).split(':')[0];
      if (!freshSignIn.has(account + me.device_id)) { freshSignIn.set(account, { device: me.device_id, until: now() + FRESH_MS }); freshSignIn.set(account + me.device_id, { device: '', until: 0 }); } // once for each sign-in
      return json(200, { browserSessionsEnded: await endBrowserSessions(account), otherPhonesEnded: await endPhoneSessions(account, me.device_id) });
    }
    if (url.pathname === '/v1/links/open') return openLink(url.searchParams.get('ticket') ?? '', res);
    if (url.pathname === '/v1/links/confirmed') {
      res.setHeader('access-control-allow-origin', 'http://localhost:8080'); res.setHeader('access-control-allow-credentials', 'true');
      linkConfirmed(req, url.searchParams.get('code') ?? ''); return json(200, {});
    }
    if (url.pathname.startsWith('/v1/links')) {
      const account = await phoneOf(req);
      if (req.method === 'POST' && url.pathname === '/v1/links/approve') return json(200, { url: await approveLink(account, (await body(req)).uri) });
      if (req.method === 'POST' && url.pathname === '/v1/links/complete') {
        for (const [k, l] of links) if (l.account === account && l.stage === 'confirmed') links.delete(k);
        return json(200, { browserSessionsEnded: await endBrowserSessions(account) });
      }
      const list = await sessions(account, cfg.ids.web);
      if (req.method === 'GET') return json(200, { browsers: list.map((x: any) => ({ id: x.id, device: /:device:(\S+)/.exec(x.attributes.scope)?.[1], lastActive: x.attributes.last_active_at ?? x.attributes.created_at })) });
      if (req.method === 'DELETE') {
        const id = url.pathname.split('/')[3], chosen = list.filter((x: any) => !id || x.id === id);
        if (!chosen.length) throw new Refused(404, 'not_found');
        for (const x of chosen) await adminApi('POST', `/oauth2-sessions/${x.id}/finish`);
        return json(200, { removed: chosen.length });
      }
    }
    if (url.pathname.startsWith('/v1/recovery/')) {
      const account = await phoneOf(req), auth = req.headers.authorization!;
      const device = ((await (await fetch(HS + '/_matrix/client/v3/account/whoami', { headers: { authorization: auth } })).json()) as any).device_id;
      if (req.method === 'POST' && url.pathname === '/v1/recovery/start-fresh') return json(200, await startFresh(account, device));
      if (req.method === 'POST' && url.pathname === '/v1/recovery/key-changed') return json(200, await forgetOldCopies(account, device, auth));
      if (req.method === 'GET' && url.pathname === '/v1/recovery/old') return json(200, { copies: (kept.get(account) ?? []).filter((k) => k.expires > now()) });
    }
    if (url.pathname === '/test/kept') { for (const [a, l] of kept) kept.set(a, l.filter((k) => k.expires > now())); return json(200, { accounts: [...kept.values()].filter((l) => l.length).length, all: [...kept.values()] }); }
    if (url.pathname === '/test/sms') return json(200, { code: outbox.get(url.searchParams.get('phone')!) });
    if (url.pathname === '/test/advance') { offset += Number(url.searchParams.get('ms')); return json(200, {}); }
    return oidc(req, res);
  } catch (e: any) {
    const known = e instanceof Refused;
    log('refused', { reason: known ? e.code : 'internal', detail: known ? undefined : String(e.message) });
    if (!res.headersSent) json(known ? e.status : 500, { error: known ? e.code : 'internal' });
  }
}).listen(9000, '127.0.0.1', () => log('ready'));
