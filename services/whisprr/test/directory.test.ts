import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { removeExpired } from '../src/db.ts';
import { service } from './setup.ts';

const DAY = 86_400_000, A = '+8801700000001', B = '+8801700000002';
async function start(t: TestContext) {
  const s = await service(); t.after(s.close);
  const as = (token: string) => ({
    get: (path: string) => s.call('GET', path, undefined, token),
    edit: (body: object) => s.call('PATCH', '/v1/profile', body, token),
    photo: (b: Buffer) => s.call('PUT', '/v1/profile/photo', b, token),
    remove: () => s.call('DELETE', '/v1/profile/photo', undefined, token),
    free: async (name: string) => (await s.call('GET', '/v1/usernames/' + encodeURIComponent(name), undefined, token)).body,
  });
  return { s, a: as(await s.person(A)), b: as(await s.person(B)) };
}
/** A JPEG as far as its headers go. */
const jpeg = (side = 512, extra: number[] = []) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, ...extra, 0xff, 0xc0, 0, 11, 8, side >> 8, side & 255, side >> 8, side & 255, 1, 1, 0x11, 0, 0xff, 0xda, 0, 2, 7, 7, 0xff, 0xd9]);

test('a new account chooses a name and username, and keeps them', async (t) => {
  const { a } = await start(t);
  assert.deepEqual((await a.get('/v1/profile')).body, { name: null, bio: '', photo: null, username: null, usernameChangeAfter: null });
  assert.equal((await a.edit({ name: '  নাজমা   আক্তার ' })).body.name, 'নাজমা আক্তার');
  const done = (await a.edit({ username: '@Najma_1' })).body;
  assert.equal(done.username, 'najma_1'); assert.equal(done.name, 'নাজমা আক্তার');
  assert.equal(done.usernameChangeAfter, '2027-01-09T10:00:00.000Z');
  assert.equal((await a.edit({ bio: 'Tea first.\nThen talk.' })).body.bio, 'Tea first.\nThen talk.');
  assert.equal((await a.edit({ bio: '' })).body.bio, '');
  assert.equal((await a.edit({ username: 'najma_1' })).status, 200, 'a repeated request is harmless');
});

test('names that are empty, invisible, too long or disguised', async (t) => {
  const { a } = await start(t);
  for (const name of ['', '   ', '\u200d', '\u202e', 'x'.repeat(51), 'x'.repeat(100_0), 5, null, {}]) assert.equal((await a.edit({ name })).body.error.code, 'invalid_name', JSON.stringify(name));
  assert.equal((await a.edit({ name: 'Rahim\u202e\u0000gnp' })).body.name, 'Rahim gnp');
  assert.equal((await a.edit({ name: 'ক্ষ'.repeat(50) })).status, 200, '50 Bangla characters, as people see them');
  assert.equal((await a.edit({ name: '👨‍👩‍👧' })).body.name, '👨‍👩‍👧');
  assert.equal((await a.edit({ bio: 'x'.repeat(161) })).body.error.code, 'invalid_bio');
});

test('usernames that break the rules, or pass for the product', async (t) => {
  const { a } = await start(t);
  for (const n of ['ab', '1abc', '_abc', 'a b c', 'a-b-c', 'নাজমা', 'x'.repeat(31), 'admın', '']) assert.equal((await a.edit({ username: n })).body.error.code, 'invalid_username', n);
  assert.equal((await a.free('ab')).error.code, 'invalid_username');
  for (const n of ['admin', 'Support', 'whisprr', 'whisprr_help', 'w_h_i_s_p_r_r', 'wh1sprr']) {
    assert.deepEqual(await a.free(n), { available: false }, n);
    assert.equal((await a.edit({ username: n })).body.error.code, 'username_taken', n);
  }
});

test('a taken username is refused, whatever its case, and nothing else is changed', async (t) => {
  const { a, b } = await start(t);
  await a.edit({ username: 'rahim' });
  assert.deepEqual(await b.free('RAHIM'), { available: false });
  assert.deepEqual(await a.free('rahim'), { available: true });
  assert.equal((await b.edit({ username: 'Rahim', name: 'B' })).body.error.code, 'username_taken');
  assert.equal((await b.get('/v1/profile')).body.name, null);
});

test('two people taking one username at the same moment: one gets it', async (t) => {
  const { a, b } = await start(t);
  for (const n of ['first', 'second', 'third']) {
    const all = await Promise.all([a, b, a, b].map((p) => p.edit({ username: n })));
    const got = [a, b].map(async (p) => (await p.get('/v1/profile')).body.username);
    assert.equal((await Promise.all(got)).filter((u) => u === 'first').length, 1);
    assert.ok(all.every((r) => r.status === 200 || r.status === 409));
  }
});

test('a username changes every 14 days, and the old one is held for 30', async (t) => {
  const { s, a, b } = await start(t);
  await a.edit({ username: 'old_name' });
  s.advance(14 * DAY - 1000);
  const early = await a.edit({ username: 'new_name' });
  assert.equal(early.body.error.code, 'username_too_soon'); assert.equal(early.body.error.changeAfter, '2027-01-09T10:00:00.000Z');
  s.advance(1000);
  assert.equal((await a.edit({ username: 'new_name' })).status, 200);
  s.advance(30 * DAY - 1000);
  await removeExpired(s.ctx.db, s.ctx.now());
  assert.deepEqual(await b.free('old_name'), { available: false });
  assert.equal((await b.edit({ username: 'old_name' })).body.error.code, 'username_taken');
  assert.deepEqual(await a.free('old_name'), { available: true }, 'its owner can take it back');
  s.advance(1000);
  assert.deepEqual(await b.free('old_name'), { available: true });
  assert.equal((await b.edit({ username: 'old_name' })).status, 200);
  await removeExpired(s.ctx.db, s.ctx.now());
  assert.equal((await b.get('/v1/profile')).body.username, 'old_name');
});

test('photos: kept, replaced and removed', async (t) => {
  const { a, b } = await start(t);
  const first = await a.photo(jpeg());
  assert.equal(first.status, 200);
  assert.equal((await a.get('/v1/profile')).body.photo, first.body.photo);
  const got = await a.get('/v1/profile/photo');
  assert.equal(got.headers['content-type'], 'image/jpeg'); assert.deepEqual(got.bytes, jpeg());
  assert.notEqual((await a.photo(jpeg(256))).body.photo, first.body.photo);
  assert.equal((await b.get('/v1/profile/photo')).status, 404);
  await a.remove();
  assert.equal((await a.get('/v1/profile')).body.photo, null); assert.equal((await a.get('/v1/profile/photo')).status, 404);
});

test('photos that are huge, not photos, or carry hidden details are refused', async (t) => {
  const { a } = await start(t);
  const exif = [0xff, 0xe1, 0, 8, ...Buffer.from('Exif\0\0')];
  for (const b of [Buffer.from('<svg onload=x>'), Buffer.from([0xff, 0xd8]), jpeg(2000), jpeg(0), jpeg(512, exif), jpeg().subarray(0, 12)]) assert.equal((await a.photo(b)).body.error.code, 'invalid_photo');
  assert.equal((await a.photo(Buffer.alloc(300_001))).status, 413);
  assert.equal((await a.get('/v1/profile')).body.photo, null);
});

test('only the signed-in phone can use the directory, and guessing names is limited', async (t) => {
  const { s, a } = await start(t);
  const web = s.signIn(await s.accountName(), 'web', 'W1');
  for (const [m, p] of [['GET', '/v1/profile'], ['PATCH', '/v1/profile'], ['GET', '/v1/profile/photo'], ['PUT', '/v1/profile/photo'], ['DELETE', '/v1/profile/photo'], ['GET', '/v1/usernames/abc']] as const) {
    assert.equal((await s.call(m, p)).status, 401); assert.equal((await s.call(m, p, undefined, web)).status, 403);
  }
  for (let i = 0; i < 200; i++) await a.free('name' + i);
  assert.equal((await a.free('one_more')).error.code, 'too_many_requests');
  s.advance(3_600_000);
  assert.deepEqual(await a.free('one_more'), { available: true });
  assert.ok(!s.logs.join().includes('name'));
});
