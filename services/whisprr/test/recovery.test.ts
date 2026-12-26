import assert from 'node:assert/strict';
import { test } from 'node:test';
import { removeExpired } from '../src/db.ts';
import { redeemTicket } from '../src/registration.ts';
import { challengeOf, service } from './setup.ts';

const PHONE = '+8801700000001', CHALLENGE = challengeOf('v'.repeat(43)), DAY = 86_400_000;
async function withBackup() {
  const s = await service(); let ticket = await s.ticket(PHONE);
  const name = await s.accountName(), user = `@${name}:whisprr.test`, data = `GET /_matrix/client/v3/user/${encodeURIComponent(user)}/account_data/`;
  const setBackup = (etag: string, identity = 'IDENTITY', signedDevice?: string) => {
    s.matrix.set('GET /_matrix/client/v3/room_keys/version', { version: '1', etag, count: 2 });
    s.matrix.set(data + 'm.secret_storage.default_key', { key: 'KEYID' });
    s.matrix.set(data + 'm.secret_storage.key.KEYID', { algorithm: 'locked' });
    s.matrix.set(data + 'm.megolm_backup.v1', { encrypted: { KEYID: 'locked' } });
    s.matrix.set('GET /_matrix/client/v3/room_keys/keys?version=1', { rooms: { '!r': { sessions: { a: 'locked' } } } });
    s.matrix.set('POST /_matrix/client/v3/keys/query', { master_keys: { [user]: { keys: { 'ed25519:m': identity } } }, self_signing_keys: { [user]: { keys: { 'ed25519:SELF': 'x' } } }, device_keys: signedDevice ? { [user]: { [signedDevice]: { signatures: { [user]: { 'ed25519:SELF': 'sig' } } } } } : {} });
  };
  const signIn = async (device: string) => { await redeemTicket(s.ctx, ticket, CHALLENGE, 'android'); const token = s.signIn(name, 'android', device); await s.call('POST', '/v1/registration/complete', {}, token); return token; };
  return { s, name, user, data, setBackup, signIn, again: async () => { s.advance(61_000); ticket = await s.ticket(PHONE); } };
}

test('the old locked copy is set aside before a new phone signs in, and kept for 30 days', async (t) => {
  const b = await withBackup(); t.after(b.s.close); b.setBackup('1');
  let phone = await b.signIn('P1');
  assert.deepEqual(b.s.acts.map((a) => a.scope), ['urn:matrix:client:api:*']);
  const read = async () => (await b.s.call('GET', '/v1/recovery/old', undefined, phone)).body.copies;
  assert.deepEqual((await read())[0].lockedKeys, { '!r': { sessions: { a: 'locked' } } });
  await b.again(); phone = await b.signIn('P2');
  assert.equal((await read()).length, 1, 'the same copy is not kept twice');
  b.setBackup('2'); await b.again(); phone = await b.signIn('P3');
  assert.equal((await read()).length, 2);
  b.s.advance(30 * DAY); assert.equal((await read()).length, 0);
  await removeExpired(b.s.ctx.db, b.s.ctx.now());
  assert.equal((await b.s.ctx.db.query('SELECT count(*)::int n FROM kept_backups')).rows[0].n, 0);
});

test('nothing is kept when recovery is off', async (t) => {
  const b = await withBackup(); t.after(b.s.close); b.setBackup('1'); b.s.matrix.set(b.data + 'm.secret_storage.default_key', {});
  const phone = await b.signIn('P1');
  assert.deepEqual((await b.s.call('GET', '/v1/recovery/old', undefined, phone)).body.copies, []);
});

test('starting fresh works once, within ten minutes, and signs browsers out', async (t) => {
  const b = await withBackup(); t.after(b.s.close);
  let phone = await b.signIn('P1'); b.s.signIn(b.name, 'web', 'BROWSER');
  const fresh = () => b.s.call('POST', '/v1/recovery/start-fresh', {}, phone);
  assert.equal((await fresh()).body.browsersSignedOut, 1);
  assert.equal((await fresh()).body.error.code, 'sign_in_again');
  await b.s.call('POST', '/v1/registration/complete', {}, phone); // repeating the last step gives no second permission
  assert.equal((await fresh()).status, 403);
  await b.again(); phone = await b.signIn('P2'); b.s.advance(10 * 60_000);
  assert.equal((await fresh()).status, 403);
});

test('only a phone signed by the owner can clear old copies, and only its own', async (t) => {
  const b = await withBackup(); t.after(b.s.close); b.setBackup('1');
  const phone = await b.signIn('P1'), clear = () => b.s.call('POST', '/v1/recovery/key-changed', {}, phone);
  assert.equal((await clear()).body.error.code, 'not_confirmed');
  b.setBackup('1', 'OTHER IDENTITY', 'P1');
  assert.equal((await clear()).body.removed, 0, 'copies of an earlier identity stay for their 30 days');
  b.setBackup('1', 'IDENTITY', 'P1');
  assert.equal((await clear()).body.removed, 1);
});
