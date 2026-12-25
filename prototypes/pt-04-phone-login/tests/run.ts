import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium, cfg, MAS, ID, HS, http, pkce, sms, verify, authorizeUrl, hop, exchange, refresh, whoami, complete, login } from './client.ts';

const results: any[] = [];
const phones = Array.from({ length: 12 }, (_, i) => `+88017000045${String(i).padStart(2, '0')}`);
const sh = (c: string, env = {}) => execSync(c, { encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function up(url: string) { for (let i = 0; i < 90; i++) { try { if ((await fetch(url)).ok) return; } catch {} await wait(1000); } throw new Error('not ready: ' + url); }
async function scenario(id: string, name: string, fn: () => Promise<Record<string, [boolean, unknown?]>>) {
  let checks: Record<string, [boolean, unknown?]>;
  try { checks = await fn(); } catch (e: any) { checks = { 'ran without error': [false, String(e.stack ?? e).slice(0, 400)] }; }
  const pass = Object.values(checks).every(([ok]) => ok);
  results.push({ id, name, pass, checks });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}`);
  for (const [k, [ok, v]] of Object.entries(checks)) console.log(`   ${ok ? 'ok ' : 'NO '} ${k}${v === undefined ? '' : ' -> ' + JSON.stringify(v)}`);
}
// Waits until a session is refused. Synapse may briefly keep accepting one that has ended.
async function refusedAfter(token: string, limit = 150_000) { const t = Date.now(); while (Date.now() - t < limit) { if ((await whoami(token)).status === 401) return Date.now() - t; await wait(50); } return null; }
const ready = () => Promise.all([up(HS + '/health'), up(MAS + '/.well-known/openid-configuration'), up(ID + '/.well-known/openid-configuration')]);
const browser = await chromium.launch();
const fresh = () => browser.newContext();
await ready();

await scenario('2a', 'Browser pages with the standard login server', async () => {
  const s = await login(await fresh(), phones[0], 'STANDARD1', { tap: true });
  // The standard page does not say which login it belongs to; record whether an old session carries over.
  const c = await fresh(), a = await login(c, phones[0], 'STDOLD1', { tap: true, complete: false }), b = await login(c, phones[2], 'STDOLD2', { tap: true });
  return { 'different number after a crash (information)': [true, a.user === b.user ? 'signed in to the WRONG account' : 'correct account'], 'signed in': [!!s.user, s.user], 'no tap needed': [s.hop.taps === 0, { taps: s.hop.taps, pages: s.hop.pages }] };
});

sh('docker compose up -d mas', { CONSENT_MODE: 'auto' }); await wait(1500); await ready();

let first: any;
await scenario('1', 'New number, correct code', async () => {
  first = await login(await fresh(), phones[1], 'PHONEA');
  return { 'Synapse accepts the session': [/^@u[a-z2-9]{12}:whisprr\.test$/.test(first.user), first.user], 'device is the one requested': [first.device === 'PHONEA000000', first.device] };
});
await scenario('2b', 'Browser pages with the custom continue page', async () => {
  const s = await login(await fresh(), phones[2], 'AUTO1');
  return { 'signed in': [!!s.user], 'no tap needed': [s.hop.taps === 0, { taps: s.hop.taps, pages: s.hop.pages, ms: s.hop.ms }] };
});
await scenario('3', 'Same number on a new phone', async () => {
  const before = await whoami(first.access);
  const second = await login(await fresh(), phones[1], 'PHONEB');
  const delay = await refusedAfter(first.access), old = await whoami(first.access), oldRefresh = await refresh('android', first.refresh);
  return { 'old phone worked before': [before.status === 200], 'same account': [!!second.user && second.user === first.user, second.user], 'new phone works': [(await whoami(second.access)).status === 200],
    'old access refused': [old.status === 401, { error: old.json?.errcode, msAfterNewPhoneReady: delay }], 'old refresh refused': [oldRefresh.status === 400, oldRefresh.json?.error] };
});
await scenario('3b', 'Two phones signing in at the same moment', async () => {
  const run = async (d: string) => { const p = pkce(), v = await verify(phones[3], await sms(phones[3]), p.challenge); return { p, d, ticket: v.json.ticket, ctx: await fresh() }; };
  const a = await run('RACE1'), b = await run('RACE2');
  const ha = await hop(a.ctx, authorizeUrl('android', a.ticket, a.p.challenge, a.d), 'android', false);
  const hb = await hop(b.ctx, authorizeUrl('android', b.ticket, b.p.challenge, b.d), 'android', false);
  const ta = (await exchange('android', ha.code!, a.p.verifier)).json, tb = (await exchange('android', hb.code!, b.p.verifier)).json;
  const both = [(await whoami(ta.access_token)).status, (await whoami(tb.access_token)).status];
  await complete(tb.access_token);
  const renew = await refresh('android', ta.refresh_token), delay = await refusedAfter(ta.access_token), last = (await whoami(tb.access_token)).status;
  return { 'before the app reports completion (information)': [true, both], 'other phone cannot renew': [renew.status === 400], 'other phone refused': [delay !== null, { msAfterCompletion: delay }], 'one phone still works': [last === 200] };
});
await scenario('4', 'Linked browser when the phone changes', async () => {
  const phone = await login(await fresh(), phones[4], 'LINKPHONE'), web = await login(await fresh(), phones[4], 'LINKWEB', { kind: 'web', tap: true });
  const next = await login(await fresh(), phones[4], 'LINKPHONE2');
  return { 'browser linked to same account': [!!web.user && web.user === phone.user], 'new phone works': [(await whoami(next.access)).status === 200], 'old phone ended': [(await whoami(phone.access)).status === 401],
    'browser session afterwards (information)': [true, (await whoami(web.access)).status === 200 ? 'still signed in' : 'ended'] };
});
await scenario('5', 'Bad codes', async () => {
  const c = pkce().challenge, n = phones[5], code = await sms(n), wrong = code === '000000' ? '111111' : '000000';
  const w = await verify(n, wrong, c); const ok = await verify(n, code, c), again = await verify(n, code, c);
  const code2 = await sms(phones[6]); await http('GET', ID + '/test/advance?ms=301000'); const late = await verify(phones[6], code2, c);
  const code3 = await sms(phones[7]); const w3 = code3 === '000000' ? '111111' : '000000'; for (let i = 0; i < 5; i++) await verify(phones[7], w3, c);
  const many = await verify(phones[7], code3, c);
  return { 'wrong code': [w.status === 400 && w.json.error === 'wrong_code', w.json], 'right code still works': [ok.status === 200], 'reused code': [again.status === 400, again.json],
    'expired code': [late.json.error === 'code_expired', late.json], 'correct code after 5 wrong tries': [many.status === 429, many.json], 'invalid number': [await sms('+88012345') === 'invalid_number'] };
});
await scenario('6', 'Reused, expired or stolen tickets', async () => {
  const n = phones[8], get = async (p: any) => (await verify(n, await sms(n), p.challenge)).json.ticket;
  const p1 = pkce(), t1 = await get(p1), ok = await hop(await fresh(), authorizeUrl('android', t1, p1.challenge, 'T1'), 'android', false);
  const reused = await hop(await fresh(), authorizeUrl('android', t1, p1.challenge, 'T2'), 'android', false);
  const p2 = pkce(), t2 = await get(p2); await http('GET', ID + '/test/advance?ms=61000'); const expired = await hop(await fresh(), authorizeUrl('android', t2, p2.challenge, 'T3'), 'android', false);
  const p3 = pkce(), t3 = await get(p3), thief = pkce(), stolen = await hop(await fresh(), authorizeUrl('android', t3, thief.challenge, 'T4'), 'android', false);
  const p4 = pkce(), t4 = await get(p4), copied = await hop(await fresh(), authorizeUrl('android', t4, p4.challenge, 'T5'), 'android', false), noKey = await exchange('android', copied.code!, thief.verifier);
  const none = await hop(await fresh(), authorizeUrl('android', undefined, pkce().challenge, 'T6'), 'android', false);
  return { 'normal ticket works': [!!ok.code], 'reused': [!reused.code, reused.pages.at(-1)], 'expired': [!expired.code, expired.pages.at(-1)], 'stolen, with thief\'s own request': [!stolen.code, stolen.pages.at(-1)],
    'whole request copied, but no app secret': [noKey.status === 400, noKey.json?.error], 'no ticket': [!none.code, none.pages.at(-1)] };
});
await scenario('6b', 'Another app reuses the browser after sign-in', async () => {
  const quick = async (ctx: any) => { const p = pkce(), h = await hop(ctx, authorizeUrl('android', undefined, p.challenge, 'EVIL'), 'android', false); return h.code ? (await exchange('android', h.code, p.verifier)).status === 200 : false; };
  const c1 = await fresh(); await login(c1, phones[9], 'SHARE1', { complete: false }); const open = await quick(c1);
  const c2 = await fresh(); const me = await login(c2, phones[9], 'SHARE2'); const closed = await quick(c2);
  return { 'if the browser session is left open': [!open, open ? 'attacker is signed in' : 'refused'], 'after the browser session is ended': [!closed, closed ? 'attacker is signed in' : 'refused'],
    'ending it leaves the app signed in': [(await whoami(me.access)).status === 200] };
});
await scenario('6c', 'Different number in the same browser', async () => {
  const c = await fresh(), a = await login(c, phones[10], 'SAME1'), b = await login(c, phones[11], 'SAME2');
  return { 'both signed in': [!!a.user && !!b.user], 'accounts are different': [a.user !== b.user, [a.user, b.user]], 'no tap needed': [b.hop.taps === 0, b.hop.pages] };
});
await scenario('6d', 'App stops before closing the browser session, then a different number signs in', async () => {
  const who = async (extra: object) => { const c = await fresh(), a = await login(c, phones[10], 'CRASH1', { complete: false });
    try { const b = await login(c, phones[11], 'CRASH2', { extra }); return a.user === b.user ? 'signed in to the WRONG account' : 'correct account, taps: ' + b.hop.taps; } catch (e: any) { return 'login stops: ' + e.message.slice(0, 90); } };
  const plain = await who({});
  return { 'correct account, no tap': [plain === 'correct account, taps: 0', plain] };
});
await scenario('7', 'Going around phone login', async () => {
  const local = first.user.slice(1).split(':')[0];
  const pw = await http('POST', MAS + '/_matrix/client/v3/login', { type: 'm.login.password', identifier: { type: 'm.id.user', user: local }, password: 'x' });
  const pwHs = await http('POST', HS + '/_matrix/client/v3/login', { type: 'm.login.password', identifier: { type: 'm.id.user', user: local }, password: 'x' });
  const reg = await http('POST', HS + '/_matrix/client/v3/register', { username: 'intruder', password: 'x', auth: { type: 'm.login.dummy' } });
  const guest = await http('POST', HS + '/_matrix/client/v3/register?kind=guest', {});
  const page = await fetch(MAS + '/register/password', { redirect: 'manual' });
  const ctx = await fresh(), pg = await ctx.newPage(); await pg.goto(MAS + '/register'); await wait(500); const regPage = [new URL(pg.url()).pathname, (await pg.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 100)]; const form = await pg.locator('input[type=password]').count();
  const dcr = await http('POST', MAS + '/oauth2/registration', { client_name: 'Other app', client_uri: 'https://example.com/', redirect_uris: ['https://example.com/cb'], token_endpoint_auth_method: 'none', response_types: ['code'], grant_types: ['authorization_code'] });
  let dcrLogin = 'not registered';
  if (dcr.status === 201) { const p = pkce(), t = (await verify(phones[2], await sms(phones[2]), p.challenge)).json.ticket;
    await pg.goto(`${MAS}/authorize?` + new URLSearchParams({ response_type: 'code', client_id: dcr.json.client_id, redirect_uri: 'https://example.com/cb', scope: 'openid', state: 's', login_hint: t, code_challenge: p.challenge, code_challenge_method: 'S256' })); await wait(500);
    dcrLogin = (await pg.locator('body').innerText()).slice(0, 80); }
  const adminPub = await http('GET', MAS + '/api/admin/v1/users'), adminUser = await http('GET', 'http://localhost:8081/api/admin/v1/users', undefined, first.access);
  return { 'password login': [pw.status >= 400, pw.json?.errcode ?? pw.status], 'password login at Synapse': [pwHs.status >= 400, pwHs.json?.errcode ?? pwHs.status], 'Matrix registration': [reg.status >= 400, reg.json?.errcode ?? reg.status], 'guest account': [guest.status >= 400, guest.json?.errcode ?? guest.status],
    'password registration page': [page.status === 303, [page.status, page.headers.get('location')]], 'registration page has no form': [form === 0, regPage],
    'unknown app may register itself (information)': [true, dcr.status], 'unknown app cannot use a ticket': [/ticket_other_client/.test(dcrLogin) || dcr.status !== 201, dcrLogin], 'admin interface not public': [adminPub.status === 404, adminPub.status], 'user token refused by admin interface': [adminUser.status >= 400 && adminUser.status <= 403, [adminUser.status, adminUser.json?.errors?.[0]?.title]] };
});
await scenario('9', 'Identity service down', async () => {
  const s = await login(await fresh(), phones[1], 'DOWN1');
  const p = pkce(), t = (await verify(phones[1], await sms(phones[1]), p.challenge)).json.ticket;
  sh('docker compose stop identity');
  const h = await hop(await fresh(), authorizeUrl('android', t, p.challenge, 'DOWN2'), 'android', false);
  const live = (await whoami(s.access)).status, r = await refresh('android', s.refresh);
  sh('docker compose start identity'); await ready();
  return { 'login does not succeed': [!h.code, h.pages.at(-1) ?? 'browser connection error'], 'existing session works': [live === 200], 'existing session can renew': [r.status === 200] };
});
await scenario('8', 'Phone numbers in Matrix databases and logs', async () => {
  const synapse = sh('docker compose exec -T postgres pg_dump -p 55432 -h 127.0.0.1 -U postgres synapse', {}), mas = sh('docker compose exec -T postgres pg_dump -p 55432 -h 127.0.0.1 -U postgres mas');
  const logs = sh('docker compose logs --no-color 2>&1');
  const hits = (t: string) => phones.filter((p) => t.includes(p.slice(4)) || t.includes(encodeURIComponent(p))).length;
  const account = first.user.slice(1).split(':')[0];
  return { 'search works (account ID is found)': [synapse.includes(account) && mas.includes(account)], 'Synapse database': [hits(synapse) === 0, { bytes: synapse.length }], 'login database': [hits(mas) === 0, { bytes: mas.length }], 'all logs': [hits(logs) === 0, { bytes: logs.length }] };
});
await browser.close();
writeFileSync('.run/output/results.json', JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.pass).map((r) => r.id);
console.log(`\n${results.length - bad.length} of ${results.length} passed${bad.length ? '; failed: ' + bad.join(', ') : ''}`);
