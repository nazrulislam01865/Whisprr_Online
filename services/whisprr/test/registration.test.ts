import assert from 'node:assert/strict';
import { test } from 'node:test';
import { redeemTicket } from '../src/registration.ts';
import { challengeOf, service } from './setup.ts';

const PHONE = '+8801700000001', CHALLENGE = challengeOf('v'.repeat(43));

test('a correct code gives a ticket, and one number always means one account', async (t) => {
  const s = await service(); t.after(s.close);
  const first = await s.call('POST', '/v1/registration/code', { phone: '+880 1700-000001' });
  assert.deepEqual(first.body, { resendAfter: 60, expiresIn: 300 });
  assert.equal(s.sent[0]!.phone, PHONE);
  assert.match(s.sent[0]!.code, /^\d{6}$/);
  assert.equal((await s.call('POST', '/v1/registration/verify', { phone: PHONE, code: s.sent[0]!.code, challenge: CHALLENGE })).status, 200);
  s.advance(61_000);
  assert.ok(await s.ticket(PHONE));
  assert.equal((await s.ctx.db.query('SELECT count(*)::int n FROM accounts')).rows[0].n, 1);
});

test('invalid numbers are refused with a clear reason', async (t) => {
  const s = await service(); t.after(s.close);
  for (const phone of ['', '01700000001', '+88017000000', '+8801200000001', '+14155550100', null, { a: 1 }]) {
    const r = await s.call('POST', '/v1/registration/code', { phone });
    assert.equal(r.status, 400); assert.equal(r.body.error.code, 'invalid_number');
    assert.ok(r.body.error.message); assert.ok(r.body.error.requestId);
  }
  assert.equal(s.sent.length, 0);
});

test('five wrong codes end the attempt, even with the right code afterwards', async (t) => {
  const s = await service(); t.after(s.close);
  await s.call('POST', '/v1/registration/code', { phone: PHONE });
  const right = s.sent[0]!.code, wrong = right === '000000' ? '000001' : '000000', verify = (code: unknown) => s.call('POST', '/v1/registration/verify', { phone: PHONE, code, challenge: CHALLENGE });
  for (let left = 4; left >= 0; left--) assert.equal((await verify(wrong)).body.error.triesLeft, left);
  assert.equal((await verify(right)).body.error.code, 'too_many_attempts');
});

test('guesses sent at the same moment are all counted', async (t) => {
  const s = await service(); t.after(s.close);
  await s.call('POST', '/v1/registration/code', { phone: PHONE });
  const right = s.sent[0]!.code, wrong = right === '000000' ? '000001' : '000000';
  const all = await Promise.all(Array.from({ length: 30 }, () => s.call('POST', '/v1/registration/verify', { phone: PHONE, code: wrong, challenge: CHALLENGE })));
  assert.equal(all.filter((r) => r.body.error.code === 'wrong_code').length, 5);
});

test('a code sent twice at the same moment works once', async (t) => {
  const s = await service(); t.after(s.close);
  await s.call('POST', '/v1/registration/code', { phone: PHONE });
  const all = await Promise.all([1, 2, 3].map(() => s.call('POST', '/v1/registration/verify', { phone: PHONE, code: s.sent[0]!.code, challenge: CHALLENGE })));
  assert.equal(all.filter((r) => r.status === 200).length, 1);
});

test('a code expires after five minutes', async (t) => {
  const s = await service(); t.after(s.close);
  await s.call('POST', '/v1/registration/code', { phone: PHONE });
  s.advance(5 * 60_000);
  assert.equal((await s.call('POST', '/v1/registration/verify', { phone: PHONE, code: s.sent[0]!.code, challenge: CHALLENGE })).body.error.code, 'code_expired');
});

test('codes can be resent after a minute, five times an hour', async (t) => {
  const s = await service(); t.after(s.close);
  const ask = () => s.call('POST', '/v1/registration/code', { phone: PHONE });
  assert.equal((await ask()).status, 200);
  const early = await ask();
  assert.equal(early.body.error.code, 'resend_too_soon'); assert.equal(early.body.error.retryAfter, 60);
  for (let i = 0; i < 4; i++) { s.advance(60_000); assert.equal((await ask()).status, 200); }
  s.advance(60_000);
  assert.equal((await ask()).body.error.code, 'too_many_codes');
  s.advance(3_600_000);
  assert.equal((await ask()).status, 200);
});

test('one network cannot request endless codes, and a daily limit protects the budget', async (t) => {
  const s = await service({ dailyLimit: 101 }); t.after(s.close);
  const ask = (i: number, network: string) => s.call('POST', '/v1/registration/code', { phone: '+88017' + String(i).padStart(8, '0') }, undefined, network);
  for (let i = 0; i < 100; i++) assert.equal((await ask(i, '198.51.100.7')).status, 200);
  assert.equal((await ask(100, '198.51.100.7')).body.error.code, 'too_many_codes');
  // A made-up address in front of the real one must not help.
  assert.equal((await ask(100, '1.2.3.4, 198.51.100.7')).body.error.code, 'too_many_codes');
  assert.equal((await ask(101, '198.51.100.8')).status, 200);
  assert.equal((await ask(102, '198.51.100.8')).body.error.code, 'sms_unavailable');
});

test('a ticket works once, for a minute, and only for the request it was made for', async (t) => {
  const s = await service(); t.after(s.close);
  const next = async () => { s.advance(61_000); return s.ticket(PHONE, CHALLENGE); };
  const refused = (ticket: string, challenge = CHALLENGE, client = 'android') => assert.rejects(redeemTicket(s.ctx, ticket, challenge, client), { code: 'ticket_invalid' });
  let ticket = await next();
  assert.equal(await redeemTicket(s.ctx, ticket, CHALLENGE, 'android'), await s.accountName());
  await refused(ticket);
  await refused(await next(), challengeOf('another app'));
  ticket = await next(); await refused(ticket, CHALLENGE, 'web'); await refused(ticket); // a wrong use also ends it
  ticket = await next(); s.advance(60_000); await refused(ticket);
  await refused('made-up');
});

test('signing in ends the old phone, and leaves linked browsers', async (t) => {
  const s = await service(); t.after(s.close);
  const ticket = await s.ticket(PHONE), name = await s.accountName();
  s.signIn(name, 'android', 'OLDPHONE'); s.signIn(name, 'web', 'BROWSER');
  await redeemTicket(s.ctx, ticket, CHALLENGE, 'android');
  assert.deepEqual(s.sessions.map((x) => x.device), ['BROWSER']);
});

test('two phones signing in together end as one, and a repeated call does nothing', async (t) => {
  const s = await service(); t.after(s.close);
  await s.ticket(PHONE); const name = await s.accountName();
  const a = s.signIn(name, 'android', 'PHONEA'), b = s.signIn(name, 'android', 'PHONEB');
  s.browserSessions.set(name, 2);
  assert.equal((await s.call('POST', '/v1/registration/complete', {}, a)).status, 200);
  assert.deepEqual(s.sessions.map((x) => x.device), ['PHONEA']); assert.equal(s.browserSessions.size, 0);
  assert.equal((await s.call('POST', '/v1/registration/complete', {}, b)).status, 401);
  s.signIn(name, 'android', 'PHONEC');
  await s.call('POST', '/v1/registration/complete', {}, a); // an old phone repeating itself must not end a newer one
  assert.ok(s.sessions.some((x) => x.device === 'PHONEC'));
});

test('numbers, codes and network addresses are not readable in the database or logs', async (t) => {
  const s = await service(); t.after(s.close);
  await s.call('POST', '/v1/registration/code', { phone: PHONE }); const code = s.sent[0]!.code;
  const dump = async () => { let all = s.logs.join('\n'); for (const x of ['accounts', 'sms_codes', 'sms_sends', 'login_tickets']) all += JSON.stringify((await s.ctx.db.query(`SELECT to_jsonb(x) j FROM ${x} x`)).rows); return all; };
  const hex = (v: string) => Buffer.from(v).toString('hex');
  let all = await dump(); assert.ok(all.includes('sms_sent') && all.length > 300, 'the search has something to search');
  for (const v of ['1700000001', '203.0.113.1', code]) assert.ok(!all.includes(v) && !all.includes(hex(v)), v);
  const { ticket } = (await s.call('POST', '/v1/registration/verify', { phone: PHONE, code, challenge: CHALLENGE })).body;
  all = await dump();
  for (const v of ['1700000001', ticket]) assert.ok(!all.includes(v) && !all.includes(hex(v)), v);
  const row = (await s.ctx.db.query('SELECT phone_encrypted e FROM accounts')).rows[0];
  assert.equal(s.ctx.vault.decrypt(row.e), PHONE);
});

test('unexpected input is refused politely', async (t) => {
  const s = await service(); t.after(s.close);
  const bad = await s.app.inject({ method: 'POST', url: '/v1/registration/code', headers: { 'content-type': 'application/json' }, payload: '{oops' });
  assert.equal(bad.statusCode, 400); assert.equal(bad.json().error.code, 'bad_request');
  assert.equal((await s.call('GET', '/v1/nothing')).body.error.code, 'not_found');
  assert.equal((await s.call('POST', '/v1/registration/verify', { phone: PHONE, code: '1', challenge: 'short' })).body.error.code, 'invalid_challenge');
  assert.equal((await s.call('POST', '/v1/registration/complete', {})).status, 401);
});
