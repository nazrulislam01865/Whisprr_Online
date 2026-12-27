// Finding a person and starting a chat, with the real servers.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Browser } from 'playwright';
import { matrix, newPhone, service, signIn, startBrowser } from './client.ts';

let browser: Browser;
before(async () => { browser = await startBrowser(); });
after(() => browser.close());

test('someone is found by username, asked, and seen by the other person', async () => {
  const [a, b, c] = await Promise.all([1, 2, 3].map(async () => signIn(await browser.newContext(), newPhone())));
  const tag = Date.now().toString(36);
  for (const [p, name] of [[a, 'rahim'], [b, 'najma']] as const) assert.equal((await service('PATCH', '/v1/profile', { name, username: `${name}_${tag}` }, p!.token)).status, 200);
  const found = await service('GET', `/v1/people/najma_${tag}`, undefined, a!.token);
  assert.equal(found.body.id, b!.user);
  const made = await matrix(a!.token, 'POST', '/createRoom', { preset: 'trusted_private_chat', is_direct: true, invite: [found.body.id], initial_state: [
    { type: 'm.room.encryption', state_key: '', content: { algorithm: 'm.megolm.v1.aes-sha2' } }, { type: 'm.room.history_visibility', state_key: '', content: { history_visibility: 'invited' } }] });
  const chat = made.body.room_id as string, other = async (p: typeof a) => (await service('POST', '/v1/chats/people', { chats: [chat] }, p!.token)).body.people[chat];
  await matrix(a!.token, 'PUT', '/sendToDevice/m.room.encrypted/1', { messages: { [b!.user]: { [b!.device]: { ciphertext: 'kept' } } } });

  assert.equal((await other(b)).username, `rahim_${tag}`, 'the request shows who asks');
  assert.equal((await other(a)).username, `najma_${tag}`);
  assert.equal(await other(c), undefined, 'a stranger learns nothing');
  assert.ok(JSON.stringify((await matrix(b!.token, 'GET', '/sync')).body.to_device).includes('kept'), 'looking does not use up waiting message keys');
  assert.equal((await matrix(b!.token, 'POST', `/rooms/${encodeURIComponent(chat)}/join`, {})).status, 200);
  assert.equal((await other(b)).id, a!.user);
});
