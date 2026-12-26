import { randomBytes } from 'node:crypto';
import { MAS, HS, http } from '../../shared/client.ts';
import { sh, wait, scenario, finish } from '../../shared/harness.ts';
import { native, signIn, phone, web, roomState, event, phoneNumber, until, close, store, type Person } from '../../shared/setup.ts';

const texts = { en: 'Lunch at the river cafe tomorrow?', bn: 'আগামীকাল দুপুরে নদীর ধারে দেখা হবে?', emoji: '👩🏽‍🚀🎉 🇧🇩 ❤️‍🔥' };
const said: string[] = Object.values(texts);
const say = (t: string) => { said.push(t); return t; };
const nativeSend = (name: string, room: string, body: string) => native('send', { name, room, body: say(body) });
const got = async (names: string[], body: string, timeout = 20000) => (await native('await', { names, body, timeout })).missing;
const nativeTry = async (name: string, room: string, raw: any) => { try { return await native('decrypt', { name, room, event: raw }); } catch (e: any) { return { error: e.message }; } };

// Amina has a phone. Babul has a phone and a linked browser. Chitra and Dina have phones.
const babulPhone = phoneNumber();
const amina = await signIn(phoneNumber(), 'AMINAPHONE'), babul = await signIn(babulPhone, 'BABULPHONE');
const chitra = await signIn(phoneNumber(), 'CHITRAPHONE'), dina = await signIn(phoneNumber(), 'DINAPHONE');
const babulWeb = await signIn(babulPhone, 'BABULWEB', 'web');
for (const [n, p] of Object.entries({ amina, babul, chitra, dina })) await phone(n, p);
// The recovery key lets the browser sign itself as Babul's. PT-02 will test doing this by QR code.
const { key } = await native('recovery', { name: 'babul' });
let page = await web(babulWeb, { recovery: key });
let chat = '', group = '';

await scenario('1', 'One-to-one chat between native and web', async () => {
  chat = (await native('create', { name: 'amina', invite: [babul.user], direct: true, state: roomState() })).room;
  await page.call('join', chat);
  const checks: any = { 'browser is signed by its owner': [page.state.signed] };
  for (const [k, t] of Object.entries(texts)) {
    await native('send', { name: 'amina', room: chat, body: t });
    checks[`native to web, ${k}`] = [!(await page.call('await', t)).missing];
    const back = say(t + ' ↩');
    await page.call('send', chat, back);
    checks[`web to native, ${k}`] = [(await got(['amina'], back)).length === 0];
  }
  checks['no page errors under strict page rules'] = [page.problems.length === 0, page.problems];
  return checks;
});

await scenario('5', 'One person with a phone and a browser', async () => {
  const a = say('For both of your devices'), b = say('Sent from my phone'), c = say('Sent from my browser');
  await native('send', { name: 'amina', room: chat, body: a });
  const both = [(await got(['babul'], a)).length === 0, !(await page.call('await', a)).missing];
  await native('send', { name: 'babul', room: chat, body: b }); await page.call('send', chat, c);
  return { 'phone and browser both read it': [both.every(Boolean), both], 'phone message appears in browser': [!(await page.call('await', b)).missing],
    'browser message appears on phone': [(await got(['babul'], c)).length === 0], 'other person reads both': [(await got(['amina'], b)).length === 0 && (await got(['amina'], c)).length === 0] };
});

const photo = Buffer.concat([Buffer.from('FFD8FFE0', 'hex'), Buffer.from('PHOTO-MARKER-7f3a'), randomBytes(3_000_000)]);
await scenario('3', 'A photo-sized file in both directions', async () => {
  const data = photo.toString('base64');
  await native('send_file', { name: 'amina', room: chat, body: say('from-native.jpg'), data });
  const w = await page.call('await', 'from-native.jpg'); const onWeb = w.missing ? '' : await page.call('getFile', 'from-native.jpg');
  await page.call('sendFile', chat, say('from-web.jpg'), data);
  await got(['amina'], 'from-web.jpg'); const onNative = (await native('get_file', { name: 'amina', body: 'from-web.jpg' })).data;
  const files = sh(`docker compose exec -T synapse sh -c 'find /tmp/media -type f -size +2000k | wc -l; grep -rl PHOTO-MARKER-7f3a /tmp/media | wc -l'`).trim().split('\n').map(Number);
  return { 'native to web is identical': [onWeb === data, { bytes: photo.length }], 'web to native is identical': [onNative === data], 'both files are stored': [files[0] === 2, files[0]], 'stored files are unreadable': [files[1] === 0] };
});

await scenario('4', 'Offline recipient, then a restart', async () => {
  await native('stop', { name: 'babul' }); await page.call('stop'); await page.page.close();
  const sent: string[] = [];
  for (let i = 1; i <= 30; i++) { const t = say(`While you were away ${i}`); sent.push(t); await native('send', { name: 'amina', room: chat, body: t }); }
  await phone('babul', babul); page = await web(babulWeb, { history: 60 }, page.context);
  await page.call('await', sent[29]); await got(['babul'], sent[29]);
  const away = (l: any[]) => l.map((m) => m.body).filter((b) => b?.startsWith('While you'));
  await until(async () => away(await page.call('messages', chat)).length >= 30, 'browser catches up').catch(() => {});
  const w = away(await page.call('messages', chat)), p = away((await native('history', { name: 'babul', room: chat })).reverse());
  return { 'browser has all 30 once, in order': [JSON.stringify(w) === JSON.stringify(sent), w.length], 'phone has all 30 once, in order': [JSON.stringify(p) === JSON.stringify(sent), p.length],
    'browser still reads messages from before the restart': [(await page.call('messages', chat)).some((m: any) => m.body === texts.bn)] };
});

let early: any, before: any, webBefore: any, webWelcome: any;
await scenario('6', 'Someone joins a group', async () => {
  group = (await native('create', { name: 'amina', invite: [babul.user], state: roomState() })).room;
  await page.call('join', group);
  await until(async () => (await native('members', { name: 'amina', room: group })).count === 2, 'Babul joins');
  early = (await nativeSend('amina', group, 'Before the others joined')).event;
  webBefore = (await page.call('send', group, say('Also before, from the browser'))).event;
  await page.call('await', 'Before the others joined'); await got(['babul'], 'Also before, from the browser');
  // One invitation from each kind of app, because both can share old keys with newcomers.
  await page.call('invite', group, chitra.user); await native('join', { name: 'chitra', room: group });
  await native('invite', { name: 'amina', room: group, user: dina.user }); await native('join', { name: 'dina', room: group });
  await until(async () => (await native('members', { name: 'amina', room: group })).count === 4, 'all join'); await wait(1000);
  before = (await nativeSend('amina', group, 'Welcome, everyone')).event;
  webWelcome = (await page.call('send', group, say('Welcome from the browser'))).event;
  const reads = [...await got(['chitra', 'dina', 'babul'], 'Welcome, everyone'), ...await got(['chitra', 'dina', 'babul'], 'Welcome from the browser')];
  const checks: any = { 'newcomers read new messages': [reads.length === 0, reads] };
  for (const [label, id] of [['native', early], ['web', webBefore]]) {
    const raw = (await event(group, id, amina)).json;
    for (const [n, p] of [['chitra', chitra], ['dina', dina]] as [string, Person][]) {
      const s = await event(group, id, p), d = await nativeTry(n, group, raw);
      checks[`${n}: earlier ${label} message withheld by server`] = [s.status === 404, s.status];
      checks[`${n}: cannot decrypt a copy of the ${label} message`] = [!!d.error, d];
    }
    checks[`Babul can decrypt the same ${label} copy`] = [!!(await nativeTry('babul', group, raw)).body];
  }
  const h = (await native('history', { name: 'chitra', room: group })).filter((m: any) => m.type === 'm.room.message' || m.type === 'm.room.encrypted');
  checks['newcomer history starts after joining'] = [h.every((m: any) => /^Welcome/.test(m.body ?? '')) && h.length === 2, h.length];
  return checks;
});

await scenario('6b', 'Comparison: history setting left at "shared"', async () => {
  const room = (await native('create', { name: 'amina', invite: [], state: roomState('shared') })).room;
  const id = (await nativeSend('amina', room, 'Meant only for earlier members')).event;
  await native('invite', { name: 'amina', room, user: dina.user }); await native('join', { name: 'dina', room }); await wait(1500);
  const raw = await event(room, id, dina); let d: any = { error: raw.status };
  for (let i = 0; raw.status === 200 && !d.body && i < 20; i++) { d = await nativeTry('dina', room, raw.json); if (!d.body) await wait(500); }
  return { 'newcomer DOES read the earlier message, so the setting matters': [!!d.body, d] };
});

await scenario('7', 'Someone is removed, and someone leaves', async () => {
  const oldKey = (await event(group, before, amina)).json.content.session_id;
  await nativeSend('amina', group, 'Last message for all four'); const ready = await got(['chitra', 'dina'], 'Last message for all four');
  await native('remove', { name: 'amina', room: group, user: chitra.user }); await native('leave', { name: 'dina', room: group });
  await until(async () => (await native('members', { name: 'amina', room: group })).count === 2 && (await page.call('members', group)) === 2, 'both leave');
  const ids = { native: (await nativeSend('amina', group, 'Only the two of us now')).event, web: (await page.call('send', group, say('Yes, only us'))).event };
  const checks: any = { 'both could read just before': [ready.length === 0], 'remaining people read on': [(await got(['babul'], 'Only the two of us now')).length === 0 && (await got(['amina', 'babul'], 'Yes, only us')).length === 0 && !(await page.call('await', 'Only the two of us now')).missing] };
  checks['nothing later is delivered'] = [(await got(['chitra', 'dina'], 'Only the two of us now', 3000)).length === 2 && (await got(['chitra', 'dina'], 'Yes, only us', 1000)).length === 2];
  const keys: string[] = [];
  for (const [label, id] of Object.entries(ids)) {
    const raw = (await event(group, id, amina)).json; keys.push(raw.content.session_id);
    for (const [n, p] of [['chitra', chitra], ['dina', dina]] as [string, Person][]) {
      const s = await event(group, id, p), d = await nativeTry(n, group, raw);
      checks[`${n}: later ${label} message withheld, and a copy cannot be decrypted`] = [s.status !== 200 && !!d.error, { status: s.status, ...d }];
    }
    checks[`Babul can decrypt the same ${label} copy`] = [!!(await nativeTry('babul', group, raw)).body];
  }
  checks['native key changed'] = [keys[0] !== oldKey]; checks['web key changed'] = [keys[1] !== (await event(group, webWelcome, amina)).json.content.session_id];
  return checks;
});

await scenario('8', 'A hidden device added by a dishonest server', async () => {
  const out = sh(`docker compose exec -T mas /mas/mas-cli manage issue-compatibility-token --config /run-config/mas-auto.yaml ${babul.user.slice(1).split(':')[0]} HIDDENDEVICE 2>&1`);
  const token = out.match(/mct_\w+/)?.[0]; if (!token) throw new Error('no token: ' + out.slice(0, 300));
  const hidden = { user: babul.user, device: 'HIDDENDEVICE', token };
  await phone('hidden', hidden, { sign: false, strategy: 'all' });
  await native('stop', { name: 'dina' }); await phone('dina', dina, { strategy: 'all' });
  await native('invite', { name: 'amina', room: group, user: dina.user }); await native('join', { name: 'dina', room: group });
  await until(async () => (await native('members', { name: 'amina', room: group })).count === 3 && (await page.call('members', group)) === 3, 'Dina joins'); await wait(2000);
  const checks: any = { 'browser knows the device is unsigned': [(await page.call('signedBy', babul.user, 'HIDDENDEVICE')) === false], "Babul's real phone counts as signed": [(await page.call('signedBy', babul.user, babul.device)) === true] };
  const ids: any = { native: (await nativeSend('amina', group, 'Secret from native')).event, web: (await page.call('send', group, say('Secret from web'))).event };
  ids.careless = (await nativeSend('dina', group, 'Sent with library defaults')).event;
  for (const k of ['native', 'web']) {
    const raw = (await event(group, ids[k], hidden)).json, h = await nativeTry('hidden', group, raw), b = await nativeTry('babul', group, raw);
    checks[`${k}: hidden device gets the locked message but no key`] = [raw?.type === 'm.room.encrypted' && !!h.error, h];
    checks[`${k}: real phone can read it`] = [!!b.body || (await got(['babul'], 'Secret from ' + k)).length === 0];
  }
  checks['comparison: with the library default the hidden device DOES read'] = [(await got(['hidden'], 'Sent with library defaults', 8000)).length === 0];
  await nativeSend('hidden', group, 'I am Babul, send money');
  checks['message from the hidden device is not shown in the browser'] = [!!(await page.call('await', 'I am Babul, send money', 4000)).missing];
  checks['nor on the phones'] = [(await got(['amina', 'babul'], 'I am Babul, send money', 1000)).length === 2];
  await native('stop', { name: 'hidden' });
  return checks;
});

await scenario('10', 'Unknown app registers with the login server', async () => {
  const body = JSON.stringify({ client_name: 'Fake', client_uri: 'https://fake.example/', redirect_uris: ['https://fake.example/cb'], token_endpoint_auth_method: 'none', grant_types: ['authorization_code'], response_types: ['code'] });
  const codes: any = {};
  for (const p of ['/oauth2/registration', '/oauth2/registration/', '//oauth2/registration', '/oauth2/%72egistration', '/x/../oauth2/registration', '/oauth2/registration?x=1'])
    codes[p] = (await fetch(MAS + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body })).status;
  const direct = (await fetch('http://localhost:8082/oauth2/registration', { method: 'POST', headers: { 'content-type': 'application/json' }, body })).status;
  const again = await signIn(phoneNumber(), 'AFTERBLOCK');
  return { 'every form of the address is refused': [Object.values(codes).every((c: any) => c >= 400), codes], 'without the gateway it would be allowed': [direct === 201, direct], 'phone login still works': [!!again.user] };
});

await scenario('2', 'What the server holds', async () => {
  // One deliberately unencrypted message proves that the search can find text.
  const control = 'Unencrypted control message 5521';
  const open = (await http('POST', `${HS}/_matrix/client/v3/createRoom`, {}, amina.token)).json.room_id;
  await http('PUT', `${HS}/_matrix/client/v3/rooms/${encodeURIComponent(open)}/send/m.room.message/1`, { msgtype: 'm.text', body: control }, amina.token);
  const db = sh('docker compose exec -T postgres pg_dump -p 55432 -h 127.0.0.1 -U postgres synapse'), logs = sh('docker compose logs --no-color 2>&1');
  // Non-English text may be stored as \u escapes, so look for both forms.
  const forms = (t: string) => { const e = JSON.stringify(t).slice(1, -1).replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); return [t, e, e.replaceAll('\\', '\\\\'), Buffer.from(t).toString('base64').replace(/=+$/, '')]; };
  const hits = (hay: string) => said.filter((t) => forms(t).some((f) => hay.includes(f)));
  const count = Number(sh(`docker compose exec -T postgres psql -p 55432 -h 127.0.0.1 -U postgres synapse -tAc "select count(*) from events where type='m.room.encrypted'"`));
  return { 'search works (unencrypted control is found)': [db.includes(control)], 'encrypted messages are present': [count >= said.length - 2, count],
    'no message text in the database': [hits(db).length === 0, { searched: said.length, found: hits(db), bytes: db.length }], 'no message text in the logs': [hits(logs).length === 0, { bytes: logs.length }],
    'no message text in the phone files either': [!sh(`grep -rlaF -e '${texts.en}' -e 'Secret from native' '${store}' || true`).trim()] };
});

await close();
finish('pt-01');
