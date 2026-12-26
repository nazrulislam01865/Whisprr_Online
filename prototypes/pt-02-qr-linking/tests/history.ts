// Full history, working without the phone, and removing browsers. COUNT=2000 gives a quick trial.
import { HS, whoami, http } from '../../shared/client.ts';
import { sh, wait, scenario, finish } from '../../shared/harness.ts';
import { native, signIn, phone, roomState, phoneNumber, until, close, type Person } from '../../shared/setup.ts';
import { tab, link, show, scan, service, type Tab } from './linking.ts';

const COUNT = Number(process.env.COUNT ?? 50_000), CHATS = 20, EACH = COUNT / CHATS, BATCH = COUNT / 100, SMALL = COUNT / 500, // 500 and 100 messages for each request in the full test
  t0 = Date.now();
const log = (m: string) => console.log(`   [${((Date.now() - t0) / 1000).toFixed(0)} s] ${m}`);
const amina = await signIn(phoneNumber(), 'HISTAMINA');
await phone('amina', amina); await native('backup', { name: 'amina' }); // no recovery key
const friends: [string, Person][] = [];
for (let i = 0; i < 5; i++) { const p = await signIn(phoneNumber(), 'HISTFRIEND' + i); await phone('friend' + i, p); friends.push(['friend' + i, p]); }

// ---- Write the history through the real server, with real encryption ----
const body = (label: string, n: number) => `${label} #${n} নমস্কার, see you at the market at ${n % 24}:${String(n % 60).padStart(2, '0')} 🙂`;
const expected = new Map<string, string>(), rooms: string[] = [];
async function openChat(c: number) {
  const [f, p] = friends[c % 5], label = `chat${c}`;
  const room = (await native('create', { name: 'amina', invite: [p.user], direct: true, state: roomState() })).room; rooms[c] = room;
  await native('join', { name: f, room });
  await until(async () => (await native('members', { name: 'amina', room })).count === 2 && (await native('members', { name: f, room })).count === 2, 'friend joins');
  if (c >= 5) return;
  // Each pair exchanges a greeting first, to stay clear of the library fault shown in scenario 13.
  await native('send', { name: 'amina', room, body: 'Hello ' + label }); await native('await', { names: [f], body: 'Hello ' + label });
  await native('send', { name: f, room, body: 'Hello back ' + label }); await native('await', { names: ['amina'], body: 'Hello back ' + label });
}
await Promise.all([0, 1, 2, 3, 4].map(openChat)); await Promise.all(Array.from({ length: CHATS - 5 }, (_, i) => openChat(i + 5)));
log('chats are open');
await Promise.all(rooms.map(async (room, c) => {
  const [f] = friends[c % 5], label = `chat${c}`;
  const [a, b] = await Promise.all([native('send_many', { name: 'amina', room, label, from: 0, step: 2, count: Math.ceil(EACH / 2) }), native('send_many', { name: f, room, label, from: 1, step: 2, count: Math.floor(EACH / 2) })]);
  a.events.forEach((id: string, i: number) => expected.set(id, body(label, i * 2))); b.events.forEach((id: string, i: number) => expected.set(id, body(label, i * 2 + 1)));
}));
log(`${expected.size} messages sent`);
await until(async () => (await native('await', { names: ['amina'], body: body('chat0', EACH - 1), timeout: 1000 })).missing.length === 0, 'phone catches up'); await wait(3000);
await native('backup_done', { name: 'amina' });
const keys = sh(`docker compose exec -T postgres psql -p 55432 -h 127.0.0.1 -U postgres synapse -tAc "select count(*) from e2e_room_keys where user_id='${amina.user}'"`).trim();
log(`phone has saved ${keys} encrypted message keys`);

// For a message the browser cannot read: can the phone, and is its key in the encrypted copy?
async function explain(id: string, room: string) {
  const e = (await http('GET', `${HS}/_matrix/client/v3/rooms/${encodeURIComponent(room)}/event/${encodeURIComponent(id)}`, undefined, amina.token)).json;
  const phoneReads = (await native('messages', { name: 'amina', room })).find((m: any) => m.id === id);
  const copied = sh(`docker compose exec -T postgres psql -p 55432 -h 127.0.0.1 -U postgres synapse -tAc "select count(*) from e2e_room_keys where user_id='${amina.user}' and session_id='${e.content.session_id}'"`).trim();
  log(`unreadable: "${expected.get(id)}" from ${e.sender === amina.user ? 'amina' : 'friend'}; phone: ${phoneReads ? phoneReads.body ? 'reads it' : 'cannot read it' : 'has not received it'}; key in encrypted copy: ${copied}; session ${e.content.session_id.slice(0, 6)}`);
}
// Compares every message in the browser with what was sent.
async function compare(t: Tab) {
  const all = await t.call('all') as { id: string; body: string; room: string }[], have = new Map(all.map((m) => [m.id, m.body]));
  let missing = 0; const wrong: string[] = []; for (const [id, text] of expected) { if (!have.has(id)) missing++; else if (have.get(id) !== text) wrong.push(id); }
  if (wrong.length) for (const id of wrong.slice(0, 8)) await explain(id, all.find((m) => m.id === id)!.room);
  return { stored: all.length, missing, wrong: wrong.length, repeated: all.length - have.size };
}
// Memory of the largest browser page process, encryption module included.
const memory = () => Math.round(Math.max(...sh("ps -eo rss,args | grep -- --type=renderer | grep -v grep | awk '{print $1}'").trim().split('\n').map(Number)) / 1024);
let peak = 0;
const done = async (t: Tab, ms: number, each?: (h: any) => void) => { const end = Date.now() + ms; for (;;) { const h = (await t.call('state')).history; if (h?.error) throw new Error('history: ' + h.error); if (h?.finished) return h; if (Date.now() > end) throw new Error('history too slow: ' + JSON.stringify(h)); each?.(h); await wait(250); } };
const read = (names: string[], text: string) => native('await', { names, body: text }).then((r) => r.missing.length === 0);

let one: Tab, two: Tab, three: Tab, cut: (offline: boolean) => Promise<unknown>;
await scenario('6', `Full history: ${COUNT} messages in ${CHATS} chats`, async () => {
  one = await tab(); await link(one, 'amina', amina);
  const progress: number[] = []; let during: any = {};
  await one.call('startHistory', { batch: BATCH });
  // Scenario 7 happens while history is still loading.
  await until(async () => (await one.call('state')).history?.saved > 0, 'loading starts');
  await native('send', { name: 'friend0', room: rooms[0], body: 'Hello while you are loading' });
  await until(() => one.call('has', 'Hello while you are loading'), 'new message appears'); during.received = !(await one.call('state')).history.finished;
  await one.call('send', rooms[0], 'Reply while loading'); during.sent = !(await one.call('state')).history.finished; during.arrived = await read(['friend0', 'amina'], 'Reply while loading');
  const h = await done(one, 600_000, (x) => { progress.push(x.saved); peak = Math.max(peak, memory()); }), c = await compare(one);
  (globalThis as any).during = during;
  return { 'everything arrived and was read': [c.missing === 0 && c.wrong === 0 && c.repeated === 0 && h.unreadable === 0, c], 'under 5 minutes': [h.total < 300_000, `${(h.total / 1000).toFixed(1)} s`], 'progress can be shown': [new Set(progress).size > (COUNT > 10_000 ? 10 : 0), new Set(progress).size + ' steps'],
    'details': [true, { 'message keys': h.keys, requests: h.requests, 'downloaded MB': +(h.bytes / 1e6).toFixed(1), 'work in ms, added up': h.ms, 'browser storage MB': Math.round(await one.call('storage') / 1e6), 'peak memory MB': peak }] };
});
await scenario('7', 'Chatting while history loads', async () => { const d = (globalThis as any).during; return { 'new message appeared before loading finished': [d.received], 'reply was sent before loading finished': [d.sent], 'reply arrived': [d.arrived] }; });
await scenario('6s', 'Searching the full history (target 1 second)', async () => {
  const rare = await one.call('search', 'chat7 #42 '), common = await one.call('search', 'market');
  return { 'finds the right message': [rare.found === 1, rare], 'common word': [common.found >= COUNT, common] };
});

await scenario('8', 'Connection lost and page reloaded midway', async () => {
  two = await tab(); await link(two, 'amina', amina); await two.call('startHistory', { batch: SMALL });
  const at = async (share: number) => until(async () => (await two.call('state')).history?.saved >= COUNT * share, `${share * 100}% loaded`);
  await at(0.15); await two.context.setOffline(true); await wait(4000); const a = (await two.call('state')).history; await wait(2000); const b = (await two.call('state')).history;
  await two.context.setOffline(false); await at(0.4); const before = (await two.call('state')).history;
  await two.page.close(); two = await tab(two.context); await two.call('resume'); await two.call('startHistory', { batch: SMALL });
  const after = await done(two, 600_000), c = await compare(two);
  return { 'paused while offline': [a.saved === b.saved && b.retries > 0, { saved: b.saved, retries: b.retries }], 'continued after a reload, not from the start': [after.resumedFrom > 0 && after.saved <= COUNT - before.saved + 4 * SMALL + 30, { 'before reload': before.saved, 'after reload': after.saved }], 'nothing missing or repeated': [c.missing === 0 && c.wrong === 0 && c.repeated === 0, c] };
});

await scenario('6b', 'Full history on a slow connection (5 Mbit/s, 100 ms delay)', async () => {
  three = await tab(); await link(three, 'amina', amina);
  const s = await three.context.newCDPSession(three.page), slow = { offline: false, latency: 100, downloadThroughput: 5e6 / 8, uploadThroughput: 1e6 / 8 };
  await s.send('Network.enable'); await s.send('Network.emulateNetworkConditions', slow); cut = (offline) => s.send('Network.emulateNetworkConditions', { ...slow, offline });
  await three.call('startHistory'); const h = await done(three, 900_000), c = await compare(three);
  return { 'everything arrived and was read': [c.missing === 0 && c.wrong === 0], 'under 5 minutes': [h.total < 300_000, `${(h.total / 1000).toFixed(1)} s`] };
});

await scenario('9', 'Phone off', async () => {
  await native('stop', { name: 'amina' });
  await one.call('send', rooms[1], 'My phone is off'); const out = await read(['friend1'], 'My phone is off');
  await native('send', { name: 'friend1', room: rooms[1], body: 'No problem' }); await until(() => one.call('has', 'No problem'), 'reply');
  // A new chat uses keys that the phone has never seen.
  const room = (await native('create', { name: 'friend2', invite: [amina.user], state: roomState() })).room;
  await http('POST', `${HS}/_matrix/client/v3/join/${encodeURIComponent(room)}`, {}, (await one.call('signed')).token);
  await until(async () => (await native('members', { name: 'friend2', room })).count === 2, 'joined'); await wait(1000);
  await native('send', { name: 'friend2', room, body: 'New chat, new key' }); await until(() => one.call('has', 'New chat, new key'), 'new key');
  await one.call('send', room, 'Got it on the web'); const back = await read(['friend2'], 'Got it on the web');
  await phone('amina', amina); await native('backup_done', { name: 'amina' }).catch(() => {});
  const caught = await read(['amina'], 'No problem') && await read(['amina'], 'New chat, new key') && await read(['amina'], 'Got it on the web');
  return { 'browser sends': [out], 'browser receives': [true], 'works with new chat keys': [back], 'phone catches up when it returns': [caught] };
});

const gone = async (t: Tab) => { const s = await t.reach('removed', 60_000), l = await t.call('leftovers'); return [l.databases.length === 0 && l.local.length === 0, { ...l, error: s.wipeError }] as [boolean, unknown]; };
await scenario('10', 'Browser limit, list and removal', async () => {
  const four = await tab(); await link(four, 'amina', amina);
  const five = await tab(), { uri } = await scan(five, 'amina', await show(five)), refused = await service('POST', '/approve', amina, { uri });
  await native('link_finish', { name: 'amina', approve: false }).catch(() => {});
  const list = (await service('GET', '', amina)).json.browsers, id = async (t: Tab) => { const d = (await t.call('signed')).device; return list.find((b: any) => b.device === d)?.id; };
  const token = (await two.call('signed')).token, other = await service('DELETE', '/' + await id(two), friends[0][1]);
  await service('DELETE', '/' + await id(two), amina); const wiped = await gone(two);
  // Removed while it is offline: it can only find out when it returns.
  await cut(true); await service('DELETE', '/' + await id(three), amina); await wait(1000); const still = (await three.call('count')) > 0; await cut(false); const wiped3 = await gone(three);
  const six = await tab(); await link(six, 'amina', amina);
  const all = await service('DELETE', '', amina), wiped6 = await gone(six);
  return { 'a fifth browser is refused': [refused.status === 409, refused.json], 'list shows all four with last activity': [list.length === 4 && list.every((b: any) => b.device && b.lastActive), list.length], 'another person cannot remove it': [other.status === 404], 'removed browser is signed out': [(await whoami(token)).status === 401],
    'and clears its saved data': wiped, 'removed while offline: clears on return': [still && wiped3[0], wiped3[1]], 'a new browser can then be linked': [true], 'one button removes all the rest': [all.json?.removed === 3 && wiped6[0], all.json] };
});
await scenario('11', 'Browser logs itself out', async () => {
  const t = await tab(); await link(t, 'amina', amina); const { token } = await t.call('signed'); await t.call('logout'); await wait(500);
  const l = await t.call('leftovers');
  return { 'session ends': [(await whoami(token)).status === 401], 'saved data is cleared': [l.databases.length === 0 && l.local.length === 0, l], 'phone no longer lists it': [(await service('GET', '', amina)).json.browsers.length === 0], 'phone stays signed in': [(await whoami(amina.token)).status === 200] };
});
log('server: ' + sh("docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' | grep -E 'synapse|postgres'").trim().replaceAll('\n', '; '));
await close();
finish('pt-02-history');
