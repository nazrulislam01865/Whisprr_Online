import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approvalSignIn, confirmApproval, openApproval } from '../src/browsers.ts';
import { service } from './setup.ts';

const uri = (code: string) => 'http://localhost:8080/link?code=' + code;
async function withPhone() {
  const s = await service(); await s.ticket('+8801700000001');
  const name = await s.accountName(), phone = s.signIn(name, 'android', 'PHONE');
  return { s, name, phone, approve: (code: string, token = phone) => s.call('POST', '/v1/devices/approvals', { uri: uri(code) }, token) };
}
const ticketOf = (url: string) => new URL(url).searchParams.get('ticket')!;

test('a phone approves one exact browser code, once', async (t) => {
  const { s, name, phone, approve } = await withPhone(); t.after(s.close);
  const { url } = (await approve('ABC-123')).body;
  const open = await s.app.inject({ url: url.replace('http://localhost:9000', '') });
  assert.equal(open.statusCode, 303); assert.equal(open.headers.location, uri('ABC123'));
  const cookie = String(open.headers['set-cookie']), secret = /whisprr_link=([^;]+)/.exec(cookie)![1]!;
  assert.match(cookie, /HttpOnly; SameSite=Lax/);
  assert.equal((await s.app.inject({ url: url.replace('http://localhost:9000', '') })).statusCode, 400, 'the link works once');
  await assert.rejects(confirmApproval(s.ctx, secret, 'ABC123'), { code: 'not_confirmed' }); // not signed in yet
  assert.equal(await approvalSignIn(s.ctx, secret), name);
  await assert.rejects(approvalSignIn(s.ctx, secret), { code: 'ticket_invalid' });
  const ask = (code: string) => s.app.inject({ url: '/link/confirmed?code=' + code, headers: { cookie: 'whisprr_link=' + secret } });
  assert.equal((await ask('ZZZ999')).statusCode, 403, 'another code');
  const ok = await ask('abc-123');
  assert.equal(ok.statusCode, 200); assert.equal(ok.headers['access-control-allow-origin'], 'http://localhost:8080');
  assert.equal((await ask('ABC123')).statusCode, 403, 'a repeat');
  s.browserSessions.set(name, 1);
  assert.equal((await s.call('POST', '/v1/devices/approvals/complete', {}, phone)).status, 200);
  assert.equal(s.browserSessions.size, 0);
});

test('approvals expire after a minute', async (t) => {
  const { s, approve } = await withPhone(); t.after(s.close);
  const first = ticketOf((await approve('ABC123')).body.url), second = ticketOf((await approve('ABC124')).body.url);
  const { secret } = await openApproval(s.ctx, first);
  s.advance(60_000);
  await assert.rejects(openApproval(s.ctx, second), { code: 'ticket_invalid' });
  await assert.rejects(approvalSignIn(s.ctx, secret), { code: 'ticket_invalid' });
});

test('only the phone may approve, list or remove browsers', async (t) => {
  const { s, name, approve } = await withPhone(); t.after(s.close);
  const browser = s.signIn(name, 'web', 'BROWSER');
  assert.equal((await approve('ABC123', browser)).body.error.code, 'phone_only');
  assert.equal((await s.call('GET', '/v1/devices', undefined, browser)).status, 403);
  assert.equal((await s.call('DELETE', '/v1/devices', undefined, browser)).status, 403);
  assert.equal((await s.call('GET', '/v1/devices')).status, 401);
});

test('addresses from elsewhere are refused', async (t) => {
  const { s, phone } = await withPhone(); t.after(s.close);
  for (const u of ['https://evil.test/link?code=ABC123', 'http://localhost:8080/other?code=ABC123', 'http://localhost:8080/link', 'nonsense', undefined, 'http://localhost:8080@evil.test/link?code=A']) {
    assert.equal((await s.call('POST', '/v1/devices/approvals', { uri: u }, phone)).body.error.code, 'invalid_address');
  }
});

test('at most four browsers, also when approved at the same moment', async (t) => {
  const { s, name, approve } = await withPhone(); t.after(s.close);
  s.signIn(name, 'web', 'B1'); s.signIn(name, 'web', 'B2');
  const all = await Promise.all(['A1', 'A2', 'A3', 'A4', 'A5'].map((c) => approve(c)));
  assert.equal(all.filter((r) => r.status === 200).length, 2);
  assert.ok(all.filter((r) => r.status !== 200).every((r) => r.body.error.code === 'too_many_browsers'));
});

test('browsers can be removed one by one or all together', async (t) => {
  const { s, name, phone } = await withPhone(); t.after(s.close);
  for (const b of ['B1', 'B2', 'B3']) s.signIn(name, 'web', b);
  s.signIn('someone-else', 'web', 'OTHER');
  assert.equal((await s.call('GET', '/v1/devices', undefined, phone)).body.browsers.length, 3);
  assert.equal((await s.call('DELETE', '/v1/devices/web-B1', undefined, phone)).body.removed, 1);
  assert.equal((await s.call('DELETE', '/v1/devices/web-OTHER', undefined, phone)).status, 404);
  assert.equal((await s.call('DELETE', '/v1/devices', undefined, phone)).body.removed, 2);
  assert.deepEqual(s.sessions.map((x) => x.device), ['PHONE', 'OTHER']);
});
