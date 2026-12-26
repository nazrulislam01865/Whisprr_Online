// Plays the Android app and a browser against the local system (services/matrix/dev.sh).
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Browser, BrowserContext } from 'playwright';

// Playwright is installed on the machine, not in this folder.
const { chromium } = createRequire(import.meta.url)('playwright') as typeof import('playwright');
export const SERVICE = 'http://localhost:9000', LOGIN = 'http://localhost:8080', MATRIX = 'http://localhost:8009';
export const ANDROID = '01KDB0000000000000ANDR0D00', WEB = '01KDB00000000000000WEB0000', RETURN = 'online.whisprr.app:/signed-in';
export const startBrowser = (): Promise<Browser> => chromium.launch();
export const newPhone = () => '+88017' + String(randomInt(1e8)).padStart(8, '0');
const network = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`;

export async function service(method: string, path: string, body?: unknown, token?: string) {
  const r = await fetch(SERVICE + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: (await r.json()) as any };
}
export const smsCode = (phone: string) => readFileSync(new URL('../matrix/.run/sms/codes.txt', import.meta.url), 'utf8').trim().split('\n').findLast((l) => l.startsWith(phone + ' '))!.split(' ')[1]!;
export async function matrix(token: string, method: string, path: string, body?: unknown) {
  const r = await fetch(MATRIX + '/_matrix/client/v3' + path, { method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: (await r.json()) as any };
}

/** One attempt to sign in, with its own secret, as the app makes it. */
export function attempt(phone: string) {
  const verifier = randomBytes(32).toString('base64url'), challenge = createHash('sha256').update(verifier).digest('base64url'), state = randomBytes(12).toString('hex'), device = 'PHONE' + randomBytes(6).toString('hex').toUpperCase();
  const scope = `openid urn:matrix:client:api:* urn:matrix:client:device:${device}`;
  return {
    device, challenge, verifier,
    async ticket(): Promise<string> {
      const asked = await service('POST', '/v1/registration/code', { phone });
      if (asked.status !== 200) throw new Error(JSON.stringify(asked.body));
      return (await service('POST', '/v1/registration/verify', { phone, code: smsCode(phone), challenge })).body.ticket;
    },
    url: (ticket: string) => `${LOGIN}/authorize?` + new URLSearchParams({ response_type: 'code', client_id: ANDROID, redirect_uri: RETURN, scope, state, code_challenge: challenge, code_challenge_method: 'S256', login_hint: ticket }),
    async redeem(code: string) {
      const r = await fetch(LOGIN + '/oauth2/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: RETURN, client_id: ANDROID, code_verifier: verifier }) });
      return { status: r.status, body: (await r.json()) as any };
    },
  };
}
/** Opens an address and reports the return to the app, or the text the person is left with. Never taps anything. */
export async function open(context: BrowserContext, url: string, wait = 8000): Promise<{ code?: string; text?: string; ms: number }> {
  const page = await context.newPage(), started = Date.now();
  let code: string | undefined;
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent', (e) => { if (e.documentURL?.startsWith(RETURN) || e.request.url.startsWith(RETURN)) code = new URL(e.request.url).searchParams.get('code') ?? undefined; });
  page.on('response', (r) => { const to = r.headers()['location']; if (to?.startsWith(RETURN)) code = new URL(to).searchParams.get('code') ?? undefined; });
  void page.goto(url).catch(() => {}); // a return to the app never finishes loading, so this is not awaited
  while (!code && Date.now() - started < wait) await new Promise((r) => setTimeout(r, 25));
  const text = code ? undefined : await page.innerText('body').catch(() => ''), ms = Date.now() - started;
  await page.close();
  return { code, text, ms };
}
export async function signIn(context: BrowserContext, phone: string) {
  const a = attempt(phone), back = await open(context, a.url(await a.ticket()));
  if (!back.code) throw new Error('no return to the app: ' + back.text);
  const token = (await a.redeem(back.code)).body.access_token as string;
  const done = await service('POST', '/v1/registration/complete', {}, token);
  if (done.status !== 200) throw new Error(JSON.stringify(done.body));
  const me = (await matrix(token, 'GET', '/account/whoami')).body;
  return { token, user: me.user_id as string, device: me.device_id as string, ms: back.ms };
}
/** Waits until the servers refuse a session. The message server may accept it for a moment longer. */
export async function endedWithin(token: string, seconds: number) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await new Promise((r) => setTimeout(r, 500))) if ((await matrix(token, 'GET', '/account/whoami')).status === 401) return true;
  return false;
}
export { network };
