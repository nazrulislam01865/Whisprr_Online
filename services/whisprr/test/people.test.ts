import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { service } from './setup.ts';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xc0, 0, 11, 8, 2, 0, 2, 0, 1, 1, 0x11, 0, 0xff, 0xda, 0, 2, 7, 7, 0xff, 0xd9]);
const CHAT = '!one:whisprr.test', idOf = (token: string) => `@${token.split(':')[1]}:whisprr.test`;

/** Two people with profiles, and a chat between them whose members the test chooses. */
async function start(t: TestContext) {
  const s = await service(); t.after(s.close);
  const [a, b, c] = [await s.person('+8801700000001'), await s.person('+8801700000002'), await s.person('+8801700000003')] as [string, string, string];
  for (const [token, name] of [[a, 'Rahim'], [b, 'Najma']] as const) {
    await s.call('PATCH', '/v1/profile', { name, username: name + '_1', bio: 'private words' }, token);
    await s.call('PUT', '/v1/profile/photo', JPEG, token);
  }
  let members: Record<string, string> = {};
  // As the message server does: only people in the chat see its members, and an invited person sees their invitation.
  s.matrix.set(`GET /_matrix/client/v3/rooms/${encodeURIComponent(CHAT)}/members`, (token: string) => {
    if (members[idOf(token)] !== 'join') throw Object.assign(new Error('no'), { status: 403 });
    return { chunk: Object.entries(members).map(([state_key, membership]) => ({ state_key, content: { membership } })) };
  });
  s.matrix.set('GET /_matrix/client/v3/sync', (token: string) => members[idOf(token)] === 'invite'
    ? { rooms: { invite: { [CHAT]: { invite_state: { events: [{ type: 'm.room.member', state_key: idOf(token), sender: idOf(a), content: { membership: 'invite' } }] } } } } } : {});
  return {
    s, a, b, c, chat: (m: Record<string, string>) => { members = Object.fromEntries(Object.entries(m).map(([token, state]) => [idOf(token), state])); },
    people: async (token: string, chats: unknown = [CHAT]) => (await s.call('POST', '/v1/chats/people', { chats }, token)).body,
    photo: (token: string) => s.call('GET', `/v1/chats/${encodeURIComponent(CHAT)}/photo`, undefined, token),
    find: (token: string, name: string) => s.call('GET', '/v1/people/' + encodeURIComponent(name), undefined, token),
  };
}

test('a person is found only by the exact username, and only the name is shown', async (t) => {
  const { a, b, find } = await start(t);
  assert.deepEqual((await find(a, '@NAJMA_1')).body, { id: idOf(b), name: 'Najma', username: 'najma_1', me: false });
  assert.equal((await find(b, 'najma_1')).body.me, true);
  for (const n of ['najma', 'najma_', 'najma_12', 'najma%1']) assert.notEqual((await find(a, n)).status, 200, n);
  assert.equal((await find(a, 'nobody_here')).body.error.code, 'no_person');
  assert.equal((await find('phone:x:y', 'najma_1')).status, 401);
});

test('a given-up username finds nobody', async (t) => {
  const { s, a, b, find } = await start(t);
  s.advance(15 * 86_400_000);
  assert.equal((await s.call('PATCH', '/v1/profile', { username: 'najma_2' }, b)).status, 200);
  assert.equal((await find(a, 'najma_1')).status, 404);
  assert.equal((await find(a, 'najma_2')).body.name, 'Najma');
});

test('searching is limited', async (t) => {
  const { a, b, find } = await start(t);
  for (let i = 0; i < 60; i++) await find(a, 'name_' + i);
  const r = await find(a, 'najma_1');
  assert.equal(r.status, 429); assert.ok(r.body.error.retryAfter > 0);
  assert.equal((await find(b, 'rahim_1')).status, 200, 'other people are not affected');
});

test('people in a chat see each other, with the photo', async (t) => {
  const { a, b, chat, people, photo } = await start(t);
  chat({ [a]: 'join', [b]: 'join' });
  const seen = (await people(a)).people[CHAT];
  assert.equal(seen.name, 'Najma'); assert.equal(seen.username, 'najma_1'); assert.equal(seen.id, idOf(b)); assert.ok(seen.photo);
  assert.deepEqual(Object.keys(seen).sort(), ['id', 'name', 'photo', 'username']);
  assert.deepEqual((await photo(b)).bytes, JPEG);
});

test('a request shows the name and username, but no photo, to either side', async (t) => {
  const { a, b, chat, people, photo } = await start(t);
  chat({ [a]: 'join', [b]: 'invite' });
  assert.deepEqual((await people(b)).people[CHAT], { id: idOf(a), name: 'Rahim', username: 'rahim_1', photo: null });
  assert.equal((await people(a)).people[CHAT].photo, null);
  for (const token of [a, b]) assert.equal((await photo(token)).status, 404);
  chat({ [a]: 'join', [b]: 'leave' });
  assert.equal((await photo(a)).status, 404, 'after declining or leaving');
  assert.deepEqual((await people(b)).people, {});
});

test('a stranger, and a chat with more people, get nothing', async (t) => {
  const { a, b, c, chat, people, photo } = await start(t);
  chat({ [a]: 'join', [b]: 'join' });
  assert.deepEqual((await people(c)).people, {});
  assert.equal((await photo(c)).status, 404);
  chat({ [a]: 'join', [b]: 'join', [c]: 'join' });
  assert.deepEqual((await people(a)).people, {});
  for (const chats of [undefined, 'x', ['../../x'], ['!a/../b:x'], Array(21).fill(CHAT)]) assert.equal((await people(a, chats ?? null)).error.code, 'invalid_chats');
});
