// Tries to break the chat rules straight through the server, as a changed app could.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { Browser } from 'playwright';
import { matrix, newPhone, signIn, startBrowser } from './client.ts';

type Person = Awaited<ReturnType<typeof signIn>>;
let browser: Browser, a: Person, b: Person, c: Person, d: Person;
before(async () => {
  browser = await startBrowser();
  [a, b, c, d] = (await Promise.all([1, 2, 3, 4].map(async () => signIn(await browser.newContext(), newPhone())))) as [Person, Person, Person, Person];
});
after(() => browser.close());

const megolm = { algorithm: 'm.megolm.v1.aes-sha2' };
const history = (value: string) => ({ type: 'm.room.history_visibility', state_key: '', content: { history_visibility: value } });
const encryption = (content: object = megolm) => ({ type: 'm.room.encryption', state_key: '', content });
const direct = (extra: object = {}) => ({ preset: 'trusted_private_chat', is_direct: true, invite: [b.user], initial_state: [encryption(), history('invited')], ...extra });
const group = (extra: object = {}) => ({ preset: 'private_chat', invite: [b.user], initial_state: [encryption(), history('joined')], ...extra });
const create = (by: Person, body: object) => matrix(by.token, 'POST', '/createRoom', body);
async function make(body: object): Promise<string> { const r = await create(a, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return '/rooms/' + encodeURIComponent(r.body.room_id); }
const state = (by: Person, chat: string, type: string, content: object, key = '') => matrix(by.token, 'PUT', `${chat}/state/${type}/${encodeURIComponent(key)}`, content);
function refused(r: { status: number; body: any }, reason: string, what = '') { assert.equal(r.status, 403, what + JSON.stringify(r.body)); assert.equal(r.body['online.whisprr.reason'], reason, what); }
const membersOf = async (chat: string) => Object.keys((await matrix(a.token, 'GET', chat + '/joined_members')).body.joined).sort();

describe('chat rules', { concurrency: true }, () => {
  test('chats without encryption, or with other history settings, are refused', async () => {
    refused(await create(a, direct({ initial_state: [history('invited')] })), 'encryption');
    refused(await create(a, direct({ initial_state: undefined })), 'encryption');
    refused(await create(a, direct({ initial_state: [encryption({ algorithm: 'none' }), history('invited')] })), 'encryption');
    refused(await create(a, group({ initial_state: [encryption({ ...megolm, rotation_period_msgs: 1_000_000 }), history('joined')] })), 'encryption');
    refused(await create(a, group({ initial_state: [encryption()] })), 'history');
    for (const value of ['shared', 'world_readable', 'other']) refused(await create(a, group({ initial_state: [encryption(), history(value)] })), 'history', value);
    refused(await create(a, group({ initial_state: [encryption(), history('joined'), history('shared')] })), 'history', 'the last one counts');
    refused(await create(a, group({ initial_state: [encryption(), history('joined'), encryption({ algorithm: 'none' })] })), 'encryption', 'the last one counts');
  });

  test('a one-to-one chat starts with exactly one other person, by invitation', async () => {
    refused(await create(a, direct({ invite: [] })), 'one_to_one');
    refused(await create(a, direct({ invite: [b.user, c.user] })), 'one_to_one');
    refused(await create(a, direct({ preset: 'public_chat' })), 'access');
    refused(await create(a, direct({ visibility: 'public' })), 'access');
    for (const rule of ['public', 'knock']) refused(await create(a, direct({ initial_state: [encryption(), history('invited'), { type: 'm.room.join_rules', state_key: '', content: { join_rule: rule } }] })), 'access', rule);
    refused(await create(a, direct({ initial_state: [encryption(), history('invited'), { type: 'm.room.third_party_invite', state_key: 'x', content: {} }] })), 'access');
  });

  test('nobody can add a third person to a one-to-one chat, before or after it is accepted', async () => {
    const chat = await make(direct());
    refused(await matrix(a.token, 'POST', chat + '/invite', { user_id: c.user }), 'one_to_one', 'before ');
    assert.equal((await matrix(b.token, 'POST', chat + '/join', {})).status, 200);
    for (const by of [a, b]) {
      // The server limits how often one person is invited, so these tries are shared between two people.
      refused(await matrix(by.token, 'POST', chat + '/invite', { user_id: c.user }), 'one_to_one');
      refused(await state(by, chat, 'm.room.member', { membership: 'invite' }, d.user), 'one_to_one');
      refused(await state(by, chat, 'm.room.join_rules', { join_rule: 'public' }), 'access');
      refused(await state(by, chat, 'm.room.third_party_invite', { display_name: 'x', key_validity_url: 'https://x.test', public_key: 'x' }, 'token'), 'fixed');
    }
    assert.equal((await matrix(c.token, 'POST', chat + '/join', {})).status, 403);
    // The place of someone who left cannot be given to another person, but they can be asked again.
    assert.equal((await matrix(b.token, 'POST', chat + '/leave', {})).status, 200);
    refused(await matrix(a.token, 'POST', chat + '/invite', { user_id: d.user }), 'one_to_one', 'after leaving ');
    assert.equal((await matrix(a.token, 'POST', chat + '/invite', { user_id: b.user })).status, 200);
    assert.equal((await matrix(b.token, 'POST', chat + '/join', {})).status, 200);
    assert.deepEqual(await membersOf(chat), [a.user, b.user].sort());
  });

  test('encryption and history never change, and a chat cannot be replaced', async () => {
    for (const body of [direct(), group()]) {
      const chat = await make(body);
      for (const value of ['shared', 'joined', 'invited', 'world_readable']) {
        const r = await state(a, chat, 'm.room.history_visibility', { history_visibility: value });
        // Sending the present value again is answered without storing anything.
        if (r.status !== 200) refused(r, 'fixed', value); else assert.equal((await matrix(a.token, 'GET', chat + '/state/m.room.history_visibility')).body.history_visibility, value);
      }
      const kept = body.initial_state[1] as ReturnType<typeof history>;
      assert.deepEqual((await matrix(a.token, 'GET', chat + '/state/m.room.history_visibility')).body, kept.content);
      refused(await state(a, chat, 'm.room.encryption', { algorithm: 'none' }), 'fixed');
      refused(await state(a, chat, 'm.room.encryption', { ...megolm, rotation_period_msgs: 1_000_000 }), 'fixed');
      refused(await state(a, chat, 'm.room.tombstone', { body: 'x', replacement_room: '!x:whisprr.test' }), 'fixed');
      assert.equal((await matrix(a.token, 'POST', chat + '/upgrade', { new_version: '11' })).status, 403);
    }
  });

  test('groups work: people are added, leave, and names change', async () => {
    const chat = await make(group({ name: 'Weekend' }));
    assert.equal((await matrix(a.token, 'POST', chat + '/invite', { user_id: c.user })).status, 200);
    for (const p of [b, c]) assert.equal((await matrix(p.token, 'POST', chat + '/join', {})).status, 200);
    assert.deepEqual(await membersOf(chat), [a.user, b.user, c.user].sort());
    assert.equal((await state(a, chat, 'm.room.name', { name: 'Weekend plans' })).status, 200);
    assert.equal((await matrix(c.token, 'POST', chat + '/leave', {})).status, 200);
    assert.equal((await membersOf(chat)).length, 2);
  });

  test('the server gives a new person the first message only after they accept', async () => {
    const chat = await make(direct());
    const sent = await matrix(a.token, 'PUT', `${chat}/send/m.room.encrypted/one`, { algorithm: megolm.algorithm, ciphertext: 'x', session_id: 'x' });
    assert.equal(sent.status, 200);
    const read = () => matrix(b.token, 'GET', chat + '/messages?dir=b&limit=50');
    // Synapse would answer for one message whose ID is known, so the ID must not appear either.
    assert.equal((await read()).status, 403);
    for (const path of ['/state', '/members', '/initialSync']) assert.equal((await matrix(b.token, 'GET', chat + path)).status, 403, path);
    assert.ok(!JSON.stringify((await matrix(b.token, 'GET', '/sync')).body).includes(sent.body.event_id));
    assert.equal((await matrix(b.token, 'POST', chat + '/join', {})).status, 200);
    assert.ok((await read()).body.chunk.some((e: any) => e.event_id === sent.body.event_id));
  });

  test('in a group, a newcomer does not get earlier messages', async () => {
    const chat = await make(group());
    await matrix(a.token, 'PUT', `${chat}/send/m.room.encrypted/one`, { algorithm: megolm.algorithm, ciphertext: 'x', session_id: 'x' });
    assert.equal((await matrix(b.token, 'POST', chat + '/join', {})).status, 200);
    assert.ok(!(await matrix(b.token, 'GET', chat + '/messages?dir=b&limit=50')).body.chunk.some((e: any) => e.type === 'm.room.encrypted'));
  });
});
