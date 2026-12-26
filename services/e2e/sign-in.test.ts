import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, describe, test } from 'node:test';
import type { Browser } from 'playwright';
import { LOGIN, MATRIX, SERVICE, WEB, attempt, endedWithin, matrix, newPhone, open, service, signIn, smsCode, startBrowser } from './client.ts';

let browser: Browser;
before(async () => { browser = await startBrowser(); });
after(() => browser.close());

describe('signing in', { concurrency: 4 }, () => {
  test('a code signs a new person in with no taps, and the same number opens the same account', async () => {
    const phone = newPhone(), first = await browser.newContext(), a = await signIn(first, phone);
    assert.match(a.user, /^@u[a-z0-9]{12}:whisprr\.test$/);
    const other = await signIn(await browser.newContext(), newPhone());
    assert.notEqual(other.user, a.user);
    // Resending is limited to once a minute, so the second sign-in uses the same waiting code path a minute later.
    await new Promise((r) => setTimeout(r, 61_000));
    const b = await signIn(first, phone);
    assert.equal(b.user, a.user);
    assert.ok(await endedWithin(a.token, 150), 'the old phone is signed out');
    assert.equal((await matrix(b.token, 'GET', '/account/whoami')).status, 200);
  });

  test('an interrupted sign-in never opens the wrong account', async () => {
    const shared = await browser.newContext(), one = attempt(newPhone()), secondPhone = newPhone();
    const back = await open(shared, one.url(await one.ticket())); // the first person stops here, and their browser session remains
    assert.ok(back.code);
    const second = await signIn(shared, secondPhone);
    const firstUser = (await matrix((await one.redeem(back.code!)).body.access_token, 'GET', '/account/whoami')).body.user_id;
    assert.notEqual(second.user, firstUser);
  });

  test('a stolen ticket, a repeated ticket and a missing ticket do not work', async () => {
    const context = await browser.newContext(), victim = attempt(newPhone()), thief = attempt(newPhone()), ticket = await victim.ticket();
    const stolen = await open(context, thief.url(ticket), 4000);
    assert.equal(stolen.code, undefined); assert.match(stolen.text!, /no longer valid/i);
    assert.equal((await open(context, victim.url(ticket), 4000)).code, undefined, 'the attempt also ended the ticket');
    assert.equal((await open(await browser.newContext(), victim.url(''), 4000)).code, undefined);
    const used = attempt(newPhone()), once = await used.ticket();
    assert.ok((await open(await browser.newContext(), used.url(once))).code);
    assert.equal((await open(await browser.newContext(), used.url(once), 4000)).code, undefined);
  });

  test('a stolen return address is useless without the app’s secret', async () => {
    const a = attempt(newPhone()), { code } = await open(await browser.newContext(), a.url(await a.ticket()));
    assert.ok(code);
    assert.equal((await attempt('x').redeem(code)).status, 400);
  });

  test('other apps cannot register, and inner addresses are not public', async () => {
    for (const path of ['/oauth2/registration', '/oauth2/%72egistration', '//oauth2/registration', '/OAUTH2/Registration', '/oauth2/./registration']) {
      const r = await fetch(LOGIN + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"client_name":"x","redirect_uris":["https://evil.test/"],"client_uri":"https://evil.test/"}' });
      assert.ok(r.status === 403 || r.status === 404, `${path} ${r.status}`);
    }
    for (const u of [LOGIN + '/api/admin/v1/users', MATRIX + '/_synapse/admin/v1/users/x', MATRIX + '//_synapse/admin/v1/users/x', SERVICE + '/test/sms']) assert.equal((await fetch(u)).status, 404, u);
  });
});

describe('approving a browser', { concurrency: 3 }, () => {
  const startLink = async () => (await (await fetch(LOGIN + '/oauth2/device', { method: 'POST', body: new URLSearchParams({ client_id: WEB, scope: 'openid urn:matrix:client:api:* urn:matrix:client:device:BROWSER' + Math.floor(Math.random() * 1e9) }) })).json()) as any;
  const linked = async (l: any) => (await fetch(LOGIN + '/oauth2/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: l.device_code, client_id: WEB }) })).status === 200;

  test('the phone approves one code with no second SMS and no taps, and can remove the browser', async () => {
    const context = await browser.newContext(), phone = await signIn(context, newPhone()), l = await startLink();
    const { body } = await service('POST', '/v1/devices/approvals', { uri: l.verification_uri_complete }, phone.token);
    const page = await context.newPage(); await page.goto(body.url);
    let ok = false; for (let i = 0; i < 40 && !ok; i++) { ok = await linked(l); if (!ok) await page.waitForTimeout(250); }
    assert.ok(ok);
    await service('POST', '/v1/devices/approvals/complete', {}, phone.token);
    const { browsers } = (await service('GET', '/v1/devices', undefined, phone.token)).body;
    assert.equal(browsers.length, 1);
    assert.equal((await service('DELETE', '/v1/devices/' + browsers[0].id, undefined, phone.token)).body.removed, 1);
  });

  test('approving one browser never approves another', async () => {
    const context = await browser.newContext(), phone = await signIn(context, newPhone()), mine = await startLink(), attacker = await startLink();
    const { body } = await service('POST', '/v1/devices/approvals', { uri: mine.verification_uri_complete }, phone.token);
    const page = await context.newPage();
    await context.route(LOGIN + '/link?code=*', (r) => r.fallback()); // the ticket is swapped for a cookie first
    await page.goto(body.url); // approves "mine"
    await page.waitForTimeout(1500);
    await page.goto(attacker.verification_uri_complete); await page.waitForTimeout(1500);
    assert.equal(await linked(attacker), false);
  });
});

test('phone numbers and codes are not in any database or log', async () => {
  const phone = newPhone(); const me = await signIn(await browser.newContext(), phone), code = smsCode(phone), folder = new URL('../matrix/', import.meta.url).pathname;
  const run = (...args: string[]) => execFileSync('docker', ['compose', ...args], { cwd: folder, encoding: 'utf8', maxBuffer: 1e9 });
  const data = ['synapse', 'login', 'whisprr'].map((d) => run('exec', '-T', 'postgres', 'pg_dump', '-U', 'postgres', '--data-only', d)).join('\n'), logs = run('logs', '--no-color');
  const name = me.user.slice(1).split(':')[0]!;
  assert.ok(data.includes(name), 'the search works'); assert.ok(logs.includes('signed_in'), 'the search works');
  const digits = phone.slice(4), hidden = [digits, Buffer.from(digits).toString('hex'), Buffer.from(phone).toString('base64').slice(0, 14)];
  for (const v of hidden) { assert.ok(!data.includes(v)); assert.ok(!logs.includes(v)); }
  assert.ok(!logs.includes(code) || /\d{6}/.test(code) && !new RegExp(`(?<![\\d.])${code}(?!\\d)`).test(logs));
});
