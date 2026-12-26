// Scenarios 14 to 21: a locked stand-by device collects message keys while no phone works.
import { HS, http, whoami } from '../../shared/client.ts';
import { sh, wait, scenario, finish } from '../../shared/harness.ts';
import { native, phone, program, store, roomState, close } from '../../shared/setup.ts';
import { type Owner, type Said, secrets, refused, owner, newPhone, recovery, replaceKey, say, chat, readable, all, none, serverCopy, sql, startFresh, matrix, accountData } from './steps.ts';
import { service as links } from '../../pt-02-qr-linking/tests/linking.ts';

const babul = await owner('babul'); await owner('attacker');
const API = HS + '/_matrix/client/unstable/org.matrix.msc3814.v1/dehydrated_device';
const device = async (p: Owner) => { const r = await http('GET', API, undefined, p.token); return r.status === 200 ? { id: r.json.device_id as string, data: r.json.device_data } : null; };
const standby = (name: string, key: string, announce = true) => native('standby', { name, key, announce });
// Contacts' apps need up to about a second to learn of a new device. Until then, they send it no keys.
const settle = () => wait(2000);
const lose = (name: string) => native('stop', { name });
// What a recovery key opens in a copy of the server's data, and whether that opens the stand-by device.
async function attack(key: string, o: Owner, copy = serverCopy(o), now?: any) {
  const r = await native('try_key', { name: 'attacker', key, data: copy.data }); secrets.push(...r.standby);
  const d = now ?? await device(o);
  return { opens: r.opens.length as number, opensStandby: !!d && r.standby.length > 0 && (await native('try_standby', { name: 'attacker', user: o.user, secret: r.standby[0], standby_id: d.id, device: d.data })).opens };
}

const away = async (name: string, withStandby: boolean) => {
  const a = await owner(name), { room, said } = await chat(a, babul, 'S14' + name, 1), key = await recovery(name); // a new chat key for every message
  if (withStandby) { await standby(name, key); await settle(); }
  const before = await device(a); await lose(name);
  const lost: Said[] = []; for (let i = 1; i <= 3; i++) lost.push(await say('babul', [], room, `S14 ${name}: sent while the phone was lost, ${i}`));
  const p = await newPhone(a, name + '2'), after = await device(p); await wait(2000);
  const between = await say('babul', [], room, `S14 ${name}: sent before the key was entered`), locked = await readable(name + '2', [...lost, between]);
  await native('recover', { name: name + '2', key }); const read = withStandby ? await standby(name + '2', key) : null;
  return { a, p, room, said, key, before, after, locked, lost: await readable(name + '2', [...said, ...lost]), between: await readable(name + '2', [between]), read };
};
let first: any, plain: any;
await scenario('14', 'Messages sent while the phone was lost', async () => {
  [first, plain] = await Promise.all([away('amina', true), away('chitra', false)]);
  return { 'without a stand-by device they stay locked (proves the check)': [plain.lost.shown === plain.said.length, plain.lost], 'locked before the key is entered': [none(first.locked), first.locked], 'with one, all are readable': [all(first.lost), first.lost], 'keys collected': [first.read.keys >= 4, first.read] };
});
await scenario('15', 'Messages sent between signing in and entering the key', async () => ({ 'without a stand-by device it stays locked (proves the check)': [none(plain.between)], 'with one, it is readable': [all(first.between), first.between] }));

await scenario('16', 'A second lost phone', async () => {
  const { a, p, key, room } = first, next = await device(p); await settle(); await lose('amina2');
  const lost = await say('babul', [], room, 'S16: sent while the second phone was lost'), q = await newPhone(a, 'amina3');
  await native('recover', { name: 'amina3', key }); const r = await standby('amina3', key), back = await readable('amina3', [...first.said, lost]), third = await device(q);
  await native('backup_done', { name: 'amina3' });
  // A phone that does not use the stand-by device must still get those messages from the key copy.
  await newPhone(a, 'amina4'); await native('recover', { name: 'amina4', key }); const saved = await readable('amina4', [...first.said, lost]);
  return { 'a new stand-by device was made': [!!next && next.id !== first.before.id && !!third && third.id !== next.id], 'it works again': [all(back), { ...back, ...r }], 'collected keys are saved in the key copy': [all(saved), saved] };
});

await scenario('18', 'Replace the key, turn recovery off, start fresh', async () => {
  const a = await owner('dipu'), { room } = await chat(a, babul, 'S18', 1), key1 = await recovery('dipu'); await standby('dipu', key1);
  const saved = serverCopy(a), d1 = await device(a), works = await attack(key1, a), key2 = await replaceKey('dipu');
  const old = await attack(key1, a), oldSaved = await attack(key1, a, saved), oldBoth = await attack(key1, a, saved, d1), fresh2 = await attack(key2, a), d2 = await device(a);
  await settle(); await lose('dipu'); const lost = await say('babul', [], room, 'S18: sent after the key was replaced');
  const b = await newPhone(a, 'dipu2'); await native('recover', { name: 'dipu2', key: key2 }); await standby('dipu2', key2); const back = await readable('dipu2', [lost]);
  await native('turn_off', { name: 'dipu2' }); const off = await device(b), stored = Object.entries(serverCopy(a).data).filter(([k, v]) => /msc3814/.test(k) && JSON.stringify(v) !== '{}');
  const key3 = await recovery('dipu2'); await standby('dipu2', key3); const had = await device(b);
  const c = await newPhone(a, 'dipu3'); await startFresh(c); const gone = await device(c), left = await attack(key3, a);
  return { 'key opens the device before (proves the check)': [works.opensStandby, works], 'old key opens nothing after replacing': [old.opens === 0 && !old.opensStandby, old], 'old key with an earlier copy does not open the new device': [!oldSaved.opensStandby && d1!.id !== d2!.id], 'old key with an earlier copy of everything (information)': [true, oldBoth],
    'new key works, and collects messages': [fresh2.opensStandby && all(back), back], 'turning off removes it': [off === null && stored.length === 0], 'starting fresh removes it': [!!had && gone === null && !left.opens, left] };
});

await scenario('19', 'Side effects', async () => {
  const { a, room, before, after } = first, q = { name: 'amina4' }, me = await newPhone(a, 'amina5'); await native('recover', { name: 'amina5', key: first.key }); await standby('amina5', first.key);
  const d = await device(me), r = await matrix('POST', '/keys/query', me, { device_keys: { [a.user]: [] } }), self = Object.keys(r.json.self_signing_keys[a.user].keys)[0], signed = !!r.json.device_keys[a.user][d!.id]?.signatures?.[a.user]?.[self];
  const list = await links('GET', '', me), devices = (await matrix('GET', '/devices', me)).json.devices;
  await say('amina5', ['babul'], room, 'S19: hello from the phone with a stand-by device');
  // A stand-by device that the owner has not signed must receive no keys: someone with only the SMS code could add one.
  const b = await owner('esha'), c = await chat(b, babul, 'S19b', 1), k = await recovery('esha'); await standby('esha', k); await settle(); await lose('esha');
  const thief = await newPhone(b, 'esha2'), good = await device(thief);
  const forged = await http('PUT', API, { device_id: 'FORGED0000', device_data: { algorithm: 'x' }, initial_device_display_name: 'x', device_keys: { user_id: b.user, device_id: 'FORGED0000', algorithms: ['m.olm.v1.curve25519-aes-sha2', 'm.megolm.v1.aes-sha2'], keys: { 'curve25519:FORGED0000': 'A'.repeat(43), 'ed25519:FORGED0000': 'A'.repeat(43) }, signatures: {} } }, thief.token), now = await device(thief);
  await wait(1500); await say('babul', [], c.room, 'S19: is a forged device given keys?'); await wait(1000);
  const sent = Number(sql(`select count(*) from device_inbox where user_id='${b.user}' and device_id='FORGED0000'`));
  return { "it survives the login server's sign-out": [!!before && before.id === after?.id], 'it is signed by its owner': [signed], 'contact sees no security notice': [(await native('notices', { name: 'babul', room })).length === 0], 'not listed as a linked browser': [list.json.browsers.length === 0], 'shown in the standard device list (information)': [true, devices.some((x: any) => x.device_id === d!.id)],
    'an unsigned replacement gets no keys': [sent === 0, { sent, forged: forged.status }], 'but someone with only the SMS code can replace the real one (information)': [true, good?.id !== now?.id] };
});

// Which contacts' apps give keys to a new stand-by device? Synapse announces it before its keys are stored.
await scenario('21', 'Every contact learns of the stand-by device', async () => {
  const reached = async (name: string, announce: boolean) => {
    const a = await owner(name), friends = await Promise.all(Array.from({ length: 10 }, (_, i) => owner(name + i))), rooms: string[] = [], state: any = roomState(); state[0].content.rotation_period_msgs = 1;
    for (const f of friends) { const { room } = await native('create', { name: f.name, invite: [a.user], direct: true, state }); await native('join', { name, room }); rooms.push(room); await say(f.name, [name], room, `S21: hello from ${f.name}`); await say(name, [f.name], room, `S21: hello ${f.name}`); }
    const key = await recovery(name); await standby(name, key, announce); await settle(); await lose(name);
    const lost = await Promise.all(friends.map((f, i) => say(f.name, [], rooms[i], `S21: are you there? ${f.name}`)));
    await newPhone(a, name + 'x'); await native('recover', { name: name + 'x', key }); await standby(name + 'x', key);
    return readable(name + 'x', lost);
  };
  const without = await reached('gita', false), withIt = await reached('hasan', true);
  return { 'server alone: messages readable (information)': [true, without], 'when the phone makes contacts look again: all readable': [all(withIt), withIt] };
});

await scenario('17', 'Many messages while away', async () => {
  const people = Number(process.env.PEOPLE ?? 20), each = 100, a = await owner('farid'), friends: Owner[] = [], rooms: string[] = [];
  for (let i = 0; i < people; i += 5) friends.push(...await Promise.all(Array.from({ length: Math.min(5, people - i) }, (_, k) => owner('friend' + (i + k)))));
  const state: any = roomState(); state[0].content.rotation_period_msgs = 5;
  for (const f of friends) { const { room } = await native('create', { name: f.name, invite: [a.user], direct: true, state }); await native('join', { name: 'farid', room }); rooms.push(room); await say(f.name, ['farid'], room, `hello from ${f.name}`); await say('farid', [f.name], room, `hello ${f.name}`); }
  const key = await recovery('farid'); await standby('farid', key); await settle(); await lose('farid');
  const sent = (await Promise.all(friends.map(async (f, i) => { const { events } = await native('send_many', { name: f.name, room: rooms[i], label: f.name, count: each }); return events.map((id: string, n: number) => ({ id, body: `${f.name} #${n} নমস্কার, see you at the market at ${n % 24}:${String(n % 60).padStart(2, '0')} 🙂` })); }))).flat() as Said[];
  const p = await newPhone(a, 'farid2', false), stops: string[] = [];
  // The app is stopped while it reads the stand-by device, then tries again.
  for (const ms of [30, 80, 150]) {
    const app = program(); await app.call('start', { name: 'x', server: HS, user: p.user, device: p.device, token: p.token, store: `${store}/farid2`, sign: false }); await app.call('recover', { name: 'x', key });
    let at = 'reading'; const work = app.call('standby', { name: 'x', key }).then(() => { at = 'finished'; }, () => {}); await wait(ms); stops.push(`${ms} ms: ${at}`); await app.kill(); await work;
  }
  await phone('farid2', p, { sign: false }); await native('recover', { name: 'farid2', key }); const r = await standby('farid2', key), back = await readable('farid2', sent);
  return { 'stopped while reading': [stops.some((s) => /reading/.test(s)), stops], 'every message is readable': [all(back), back], 'time to read the stand-by device': [true, r] };
});

await scenario('20', 'What the server sees', async () => {
  const dump = (d: string) => sh(`docker compose exec -T postgres pg_dump -p 55432 -h 127.0.0.1 -U postgres ${d}`), db = dump('synapse') + dump('mas'), logs = sh('docker compose logs --no-color 2>&1');
  await attack(first.key, first.a); const unique = [...new Set(secrets)], hits = (h: string) => unique.filter((s) => [s, s.replace(/=+$/, '')].some((f) => h.includes(f))).length;
  return { 'search works (user ID and stand-by data are found)': [db.includes(babul.user) && db.includes('msc3814')], 'databases': [hits(db) === 0, { secretsSearched: unique.length }], 'logs': [hits(logs) === 0] };
});
finish('pt-03-standby'); await close(); process.exit();
