// Stands in for the Android app. The browser plays the part of an Android Custom Tab.
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
process.chdir(import.meta.dirname); // settings and results live in shared/.run
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
export const { chromium } = require('playwright');
export const cfg = JSON.parse(readFileSync('.run/config/identity.json', 'utf8'));
export const MAS = 'http://localhost:8080', ID = 'http://localhost:9000', HS = 'http://localhost:8008';
const REDIRECT = { android: 'online.whisprr.test:/callback', web: 'http://localhost:9999/callback' };
export type Kind = 'android' | 'web';

export async function http(method: string, url: string, body?: unknown, token?: string) {
  const form = body instanceof URLSearchParams;
  const r = await fetch(url, { method, headers: { ...(body && !form ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: form ? body : body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json: any = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
export const pkce = () => { const verifier = randomBytes(32).toString('base64url'); return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }; };
export async function sms(phone: string) {
  const r = await http('POST', ID + '/v1/registration/code', { phone });
  if (r.status !== 200) return r.json.error as string;
  return (await http('GET', `${ID}/test/sms?phone=${encodeURIComponent(phone)}`)).json.code as string;
}
export const verify = (phone: string, code: string, challenge: string, kind: Kind = 'android') =>
  http('POST', ID + '/v1/registration/verify', { phone, code, challenge, testWebClient: kind === 'web' });
export function authorizeUrl(kind: Kind, ticket: string | undefined, challenge: string, device: string, extra = {}) {
  return `${MAS}/authorize?` + new URLSearchParams({ response_type: 'code', client_id: cfg.ids[kind], redirect_uri: REDIRECT[kind], state: 's',
    scope: `openid urn:matrix:client:api:* urn:matrix:client:device:${pad(device)}`, code_challenge: challenge, code_challenge_method: 'S256',
    ...(ticket ? { login_hint: ticket } : {}), ...extra });
}
// The login server refuses device IDs shorter than 10 characters.
export const pad = (d: string) => d.padEnd(12, '0');
export type Hop = { pages: string[]; taps: number; code?: string; error?: string; ms: number };
// Follows the browser hop. `tap` allows pressing "Continue" when a page asks for it.
export async function hop(context: any, url: string, kind: Kind, tap: boolean): Promise<Hop> {
  const page = await context.newPage(), start = Date.now(), out: Hop = { pages: [], taps: 0, ms: 0 };
  let done: string | undefined;
  page.on('response', async (r: any) => {
    const to = r.headers()['location'];
    if (to?.startsWith(REDIRECT[kind])) done = to;
  });
  // Not awaited: the final redirect goes to the app's own address, which a browser cannot load.
  page.goto(url, { waitUntil: 'commit' }).catch(() => {});
  let seen = '';
  for (let i = 0; i < 60 && !done; i++) {
    await page.waitForTimeout(100);
    const info = await page.evaluate(() => ({ url: location.pathname, text: (document.querySelector('h1')?.textContent ?? document.body.innerText).trim().replace(/\s+/g, ' ').slice(0, 90) })).catch(() => null);
    if (!info || done) continue;
    const label = `${info.url.replace(/[0-9A-Z]{26}/g, '<id>').replace(/\/interaction\/.*/, '/interaction/<id>')}: ${info.text}`;
    if (label !== seen && info.text) { seen = label; out.pages.push(label); }
    const button = page.getByRole('button', { name: 'Continue', exact: true });
    if (tap && info.url.startsWith('/consent') && await button.count()) { out.taps++; await button.click().catch(() => {}); await page.waitForTimeout(300); }
  }
  out.ms = Date.now() - start;
  if (done) { const q = new URL(done).searchParams; out.code = q.get('code') ?? undefined; out.error = q.get('error') ?? undefined; }
  await page.close(); return out;
}
export const exchange = (kind: Kind, code: string, verifier: string) => http('POST', MAS + '/oauth2/token',
  new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier: verifier, client_id: cfg.ids[kind], redirect_uri: REDIRECT[kind] }));
export const refresh = (kind: Kind, token: string) => http('POST', MAS + '/oauth2/token', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: token, client_id: cfg.ids[kind] }));
export const whoami = (token: string) => http('GET', HS + '/_matrix/client/v3/account/whoami', undefined, token);
export const complete = (token: string) => http('POST', ID + '/v1/registration/complete', undefined, token);

export async function login(context: any, phone: string, device: string, opt: { kind?: Kind; tap?: boolean; complete?: boolean; extra?: object } = {}) {
  const kind = opt.kind ?? 'android', p = pkce();
  const v = await verify(phone, await sms(phone), p.challenge, kind);
  if (v.status !== 200) throw new Error('verify ' + v.text);
  const h = await hop(context, authorizeUrl(kind, v.json.ticket, p.challenge, device, opt.extra), kind, opt.tap ?? false);
  if (!h.code) throw new Error('no login code; pages: ' + JSON.stringify(h.pages));
  const t = await exchange(kind, h.code, p.verifier);
  if (t.status !== 200) throw new Error('token exchange ' + t.text);
  const me = await whoami(t.json.access_token);
  if (me.status !== 200) throw new Error('Synapse refused the new session ' + me.text);
  if (opt.complete ?? kind === 'android') { const c = await complete(t.json.access_token); if (c.status !== 200) throw new Error('complete ' + c.text); }
  return { hop: h, access: t.json.access_token as string, refresh: t.json.refresh_token as string, user: me.json?.user_id as string, device: me.json?.device_id as string };
}
