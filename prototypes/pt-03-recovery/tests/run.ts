import { createServer, request } from 'node:http';
import { randomBytes } from 'node:crypto';
import { HS, http, whoami } from '../../shared/client.ts';
import { sh, wait, scenario, finish } from '../../shared/harness.ts';
import { native, phone, program, store, until, close } from '../../shared/setup.ts';
import { tab, link } from '../../pt-02-qr-linking/tests/linking.ts';
import { type Said, secrets, refused, owner, newPhone, recovery, replaceKey, say, chat, readable, all, none, smsCount, serverCopy, tryKey, service, kept, advance, DAY, startFresh, matrix, accountData } from './steps.ts';

const deep = (v: any): string[] => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(deep) : [];
const babul = await owner('babul'), attacker = await owner('attacker');
const historyIn = async (t: any) => { await t.call('startHistory'); for (let i = 0; i < 200; i++) { const h = (await t.call('state')).history; if (h?.finished || h?.error) break; await wait(100); } return (await t.call('all')) as any[]; };
const inBrowser = (rows: any[], said: Said[]) => ({ shown: said.filter((s) => rows.some((r) => r.id === s.id && r.body === s.body)).length, of: said.length });
const browserSecrets = async (t: any) => { const s = await t.call('secrets'); secrets.push(...deep(s).filter((x) => x.length > 40 && !/^m\./.test(x))); return s; };

await scenario('1', 'New phone with the correct recovery key', async () => {
  const amina = await owner('amina'), { room, said } = await chat(amina, babul, 'S1'), key = await recovery('amina');
  const photo = randomBytes(300_000).toString('base64');
  const f = await native('send_file', { name: 'babul', room, body: 'market.jpg', data: photo });
  await native('await', { names: ['amina'], body: 'market.jpg' }); await native('backup_done', { name: 'amina' });
  const before = smsCount(), p = await newPhone(amina, 'amina2');
  const old = (await whoami(amina.token)).status, locked = await readable('amina2', said);
  const t = Date.now(); await native('recover', { name: 'amina2', key }); const ms = Date.now() - t;
  const back = await readable('amina2', [...said, { id: f.event, body: 'market.jpg' }]), state = await native('recovery_state', { name: 'amina2' });
  await say('amina2', ['babul'], room, 'S1: hello from my new phone'); await say('babul', ['amina2'], room, 'S1: good to hear from you');
  return { 'old phone is signed out': [old === 401], 'one SMS code': [smsCount() === before + 1], 'old messages are locked before the key is entered': [none(locked), locked],
    'old messages return, same IDs and text': [all(back), back], 'photo returns': [(await native('get_file', { name: 'amina2', body: 'market.jpg' })).data === photo], 'new messages work both ways': [true],
    'phone is signed and saves keys': [state.signed && state.backup, state], 'contact sees no security notice': [(await native('notices', { name: 'babul', room })).length === 0], 'time to accept the key': [true, ms + ' ms'] };
});

await scenario('3', 'Wrong key, mistyped key, or no recovery', async () => {
  const a = await owner('dalia'), { room, said } = await chat(a, babul, 'S3'), key = await recovery('dalia'), other = await owner('emon'), otherKey = await recovery('emon');
  await newPhone(a, 'dalia2');
  const before = JSON.stringify(serverCopy(a)), i = key.search(/[1-9A-Z](?=\S* )/), typo = key.slice(0, i) + (key[i] === 'T' ? 'U' : 'T') + key.slice(i + 1);
  const wrong = await refused(native('recover', { name: 'dalia2', key: otherKey })), mistyped = await refused(native('recover', { name: 'dalia2', key: typo })), empty = await refused(native('recover', { name: 'dalia2', key: '' }));
  const same = JSON.stringify(serverCopy(a)) === before, locked = await readable('dalia2', said), signed = (await native('recovery_state', { name: 'dalia2' })).signed;
  await native('recover', { name: 'dalia2', key });
  const back = await readable('dalia2', said);
  // Someone who never turned recovery on.
  const g = await owner('gazi'), c = await chat(g, babul, 'S3b'), g2 = await newPhone(g, 'gazi2');
  const noRecovery = await refused(native('recover', { name: 'gazi2', key }));
  await startFresh(g2);
  await say('gazi2', ['babul'], c.room, 'S3b: carrying on without old messages'); await say('babul', ['gazi2'], c.room, 'S3b: welcome back');
  return { "another account's key": [wrong !== 'accepted', wrong], 'one letter wrong': [mistyped !== 'accepted', mistyped], 'nothing typed': [empty !== 'accepted', empty], 'stored data is unchanged': [same], 'messages stay locked': [none(locked) && !signed, locked],
    'the correct key still works': [all(back), back], 'no recovery set up: clear error': [noRecovery !== 'accepted', noRecovery], 'no recovery set up: can carry on': [true, await readable('gazi2', c.said)] };
});

await scenario('4', 'Recovery is interrupted', async () => {
  const a = await owner('hena'), { said } = await chat(a, babul, 'S4'), key = await recovery('hena');
  // The app is stopped at once, again and again, at different moments, always with the same storage.
  const p = await newPhone(a, 'hena2', false), stops: string[] = [];
  for (const ms of [5, 20, 40, 70, 110, 160, 230, 320]) {
    const app = program(); await app.call('start', { name: 'x', server: HS, user: p.user, device: p.device, token: p.token, store: `${store}/hena2`, sign: false });
    let at = 'recovering';
    const work = (async () => { await app.call('recover', { name: 'x', key }); at = 'loading history'; await app.call('load_history', { name: 'x' }); at = 'finished'; })().catch(() => {});
    await wait(ms); stops.push(`${ms} ms: ${at}`); await app.kill(); await work;
  }
  await phone('hena2', p, { sign: false }); await native('recover', { name: 'hena2', key });
  const back = await readable('hena2', said), state = await native('recovery_state', { name: 'hena2' });
  // The connection disappears for four seconds during recovery, then returns.
  const q = await newPhone(a, 'hena3', false); let down = false, cut = 0;
  const line = createServer((req, res) => {
    if (down) { cut++; return req.socket.destroy(); }
    const up = request(HS + req.url, { method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode!, r.headers); r.pipe(res); }); up.on('error', () => res.destroy()); req.pipe(up);
  }).listen(8010, '127.0.0.1');
  await phone('hena3', q, { sign: false, server: 'http://localhost:8010' });
  down = true; setTimeout(() => { down = false; }, 4000);
  let tries = 0; for (; tries < 10; tries++) { if (await native('recover', { name: 'hena3', key }).then(() => true, () => false)) break; await wait(1000); }
  const again = await readable('hena3', said), state3 = await native('recovery_state', { name: 'hena3' });
  await native('stop', { name: 'hena3' }); line.closeAllConnections(); line.close();
  return { 'stopped at different moments': [new Set(stops.map((s) => s.split(': ')[1])).size > 1, stops], 'then everything returns': [all(back) && state.signed && state.backup, back], 'connection really was cut': [cut > 0, { cut, tries }], 'after the connection returns, everything is there': [all(again) && state3.signed && state3.backup, again] };
});

await scenario('5', 'Replace the recovery key', async () => {
  const a = await owner('ishan'), { room, said } = await chat(a, babul, 'S5'), key1 = await recovery('ishan'), t = await tab();
  await link(t, 'ishan', a); const b1 = await browserSecrets(t), saved = serverCopy(a), works = await tryKey(key1, saved);
  const key2 = await replaceKey('ishan'); await until(async () => (await t.call('signed')).backup === serverCopy(a).versions.at(-1)!.version, 'browser gets the new backup key');
  await t.call('state'); const b2 = await browserSecrets(t), now = serverCopy(a);
  const later = await say('babul', ['ishan'], room, 'S5: sent after the key was replaced'); await native('backup_done', { name: 'ishan' });
  const after = serverCopy(a), oldNow = await tryKey(key1, after), newNow = await tryKey(key2, after), oldSaved = await tryKey(key1, saved), savedAgainstNow = await tryKey(key1, saved, after.versions);
  await until(() => t.call('has', later.body), 'browser shows a new message');
  // The old key in the app, then the new one.
  const p = await newPhone(a, 'ishan2'), rejected = await refused(native('recover', { name: 'ishan2', key: key1 }));
  await native('recover', { name: 'ishan2', key: key2 }); const back = await readable('ishan2', [...said, later]);
  // That sign-in set a copy aside. Replacing the key again must make the service forget it.
  const mine = async () => (await service('GET', '/old', p)).json.copies.length, had = await mine();
  await replaceKey('ishan2'); const told = await service('POST', '/key-changed', p);
  // For comparison: the library's own function.
  const c = await owner('jui'); await chat(c, babul, 'S5b'); const k1 = await recovery('jui'); await replaceKey('jui', 'library_replace_key');
  return { 'old key worked before (proves the check)': [works.opens.length === 4 && works.opensKeyCopy, works], 'old key now opens nothing on the server': [oldNow.opens.length === 0 && !oldNow.opensKeyCopy, oldNow], 'new key opens everything': [newNow.opens.length === 4 && newNow.opensKeyCopy],
    'one key copy left, with a new key': [after.versions.length === 1 && after.versions[0].key !== saved.versions[0].key], 'browser received the new backup key': [JSON.stringify(b1.backup) !== JSON.stringify(b2.backup) && !!now], 'app refuses the old key': [rejected !== 'accepted', rejected],
    'new key restores everything': [all(back), back], 'service forgets the copy set aside for the old key': [had === 1 && told.json?.forgotten === 1 && await mine() === 0, { had, told: told.json }],
    'old key with an EARLIER copy of the server data (information)': [true, oldSaved], 'and that does not open the current key copy': [!savedAgainstNow.opensKeyCopy],
    "library's own function: old key afterwards (information)": [true, await tryKey(k1, serverCopy(c))] };
});

await scenario('6', 'Turn recovery off', async () => {
  const a = await owner('kamal'), { room, said } = await chat(a, babul, 'S6'), key = await recovery('kamal'), t = await tab(); await link(t, 'kamal', a);
  const before = serverCopy(a), works = await tryKey(key, before); await browserSecrets(t);
  await native('turn_off', { name: 'kamal' }); await service('POST', '/key-changed', a);
  const after = serverCopy(a), oldNow = await tryKey(key, after), stored = Object.entries(after.data).filter(([k, v]) => /secret_storage|cross_signing|megolm_backup/.test(k) && JSON.stringify(v) !== '{}').map(([k]) => k);
  await until(async () => (await t.call('signed')).backup === after.versions.at(-1)!.version, 'browser follows the new key copy');
  const later = await say('babul', ['kamal'], room, 'S6: sent after recovery was turned off'); await until(() => t.call('has', later.body), 'browser shows a new message');
  const old = inBrowser(await historyIn(t), [...said, later]);
  const t2 = await tab(); await link(t2, 'kamal', a); const fresh = inBrowser(await historyIn(t2), [...said, later]);
  const key2 = await recovery('kamal'); // and on again
  await newPhone(a, 'kamal2'); const rejected = await refused(native('recover', { name: 'kamal2', key })); await native('recover', { name: 'kamal2', key: key2 }); const back = await readable('kamal2', [...said, later]);
  return { 'key worked before (proves the check)': [works.opens.length === 4 && works.opensKeyCopy], 'old key opens nothing on the server': [oldNow.opens.length === 0, oldNow], 'its data is gone': [stored.length === 0, stored], 'only a key copy with a new key remains': [after.versions.length === 1 && after.versions[0].key !== before.versions[0].key],
    'linked browser shows old and new messages': [all(old), old], 'a newly linked browser loads everything': [all(fresh), fresh], 'recovery can be turned on again': [all(back), back], 'the first key stays refused': [rejected !== 'accepted', rejected] };
});

await scenario('7', 'Key lost, but a browser is linked', async () => {
  const a = await owner('laila'), { room, said } = await chat(a, babul, 'S7'), lost = await recovery('laila'), t = await tab(); await link(t, 'laila', a);
  const before = smsCount(), compare = async (name: string, yes: boolean) => {
    const { numbers } = await native('ask_browser', { name }); await until(async () => !!(await t.call('state')).approval?.numbers, 'browser shows numbers');
    const same = JSON.stringify((await t.call('state')).approval.numbers) === JSON.stringify(numbers);
    await t.call('answer', yes); return { same, done: await native('confirm_browser', { name }).then((r) => r.done, () => false) };
  };
  await newPhone(a, 'laila2');
  const no = await compare('laila2', false), signedNo = (await native('recovery_state', { name: 'laila2' })).signed;
  const yes = await compare('laila2', true);
  await until(async () => { const s = await native('recovery_state', { name: 'laila2' }); return s.signed && s.backup; }, 'phone gets the keys from the browser');
  const back = await readable('laila2', said), key = await replaceKey('laila2');
  const oldNow = await tryKey(lost, serverCopy(a));
  await say('laila2', ['babul'], room, 'S7: approved by my browser');
  const notices = await native('notices', { name: 'babul', room }), count = smsCount();
  await newPhone(a, 'laila3'); await native('recover', { name: 'laila3', key });
  return { 'both screens show the same numbers': [no.same && yes.same], 'answering "no" approves nothing': [!no.done && !signedNo, no], 'answering "yes" approves the phone': [yes.done], 'old messages return': [all(back), back], 'one SMS code': [count === before + 1], 'contact sees no security notice': [notices.length === 0],
    'a new recovery key works': [all(await readable('laila3', said))], 'the lost key opens nothing': [oldNow.opens.length === 0, oldNow] };
});

let fresh: any;
await scenario('8', 'Key and all devices lost: start fresh', async () => {
  const a = await owner('mitu'), { room, said } = await chat(a, babul, 'S8'), key = await recovery('mitu'), t = await tab(); await link(t, 'mitu', a); // a browser left behind somewhere
  const before = smsCount(), was = await native('identity', { name: 'babul', user: a.user }), quiet = await native('notices', { name: 'babul', room });
  const p = await newPhone(a, 'mitu2'), r = await startFresh(p), locked = await readable('mitu2', said), state = await native('recovery_state', { name: 'mitu2' });
  const n1 = await say('mitu2', ['babul'], room, 'S8: I started fresh'), n2 = await say('babul', ['mitu2'], room, 'S8: I saw a notice');
  await until(async () => (await t.call('state')).step === 'removed', 'left-behind browser is signed out');
  const notices = await native('notices', { name: 'babul', room }), is = await native('identity', { name: 'babul', user: a.user }), key2 = await recovery('mitu2');
  fresh = { a, p, room, said, key, key2, new: [n1, n2] };
  return { 'one SMS code': [smsCount() === before + 1], 'same account and chats': [p.user === a.user && locked.present === said.length], 'old messages stay locked': [none(locked), locked], 'new messages work both ways': [true], 'phone is signed and saves keys': [state.signed && state.backup, state],
    'contact sees a security notice': [quiet.length === 0 && notices.some((n: any) => n.user === a.user) && was.key !== is.key, notices], 'browsers left behind are signed out': [r.browsersSignedOut === 1], 'the old key does not open the new copy': [(await tryKey(key, serverCopy(a))).opens.length === 0] };
});

await scenario('9', 'Recovery key found within 30 days', async () => {
  const { a, p, said, key, key2 } = fresh, notMine = await recovery('babul');
  await advance(29 * DAY);
  const { copies } = (await service('GET', '/old', p)).json, wrong = await refused(native('restore_old', { name: 'mitu2', key: notMine, copies })), locked = await readable('mitu2', said);
  const r = await native('restore_old', { name: 'mitu2', key, copies }), back = await readable('mitu2', [...said, ...fresh.new]); await native('backup_done', { name: 'mitu2' });
  await newPhone(a, 'mitu3'); await native('recover', { name: 'mitu3', key: key2 });
  const next = await readable('mitu3', [...said, ...fresh.new]);
  return { 'copy is still there on day 29': [copies.length === 1], "another person's key is refused": [wrong !== 'accepted' && none(locked), wrong], 'old messages return next to the new ones': [all(back), back], 'keys restored': [true, r], 'the next phone gets them all with the new key': [all(next), next] };
});

await scenario('10', 'After 30 days', async () => {
  const a = await owner('nabil'), { room, said } = await chat(a, babul, 'S10'), key = await recovery('nabil'), p = await newPhone(a, 'nabil2'); await startFresh(p);
  await say('nabil2', ['babul'], room, 'S10: I started fresh'); const now = await say('babul', ['nabil2'], room, 'S10: a new message'), held = (await service('GET', '/old', p)).json.copies; await advance(30 * DAY + 60_000);
  const { copies } = (await service('GET', '/old', p)).json, late = await refused(native('restore_old', { name: 'nabil2', key, copies })), store = await kept();
  const back = await readable('nabil2', [now]), more = await say('nabil2', ['babul'], room, 'S10: still works');
  return { 'copy existed before': [held.length === 1], 'copy is deleted from the service': [copies.length === 0 && store.accounts === 0, { left: store.accounts }], 'the old key no longer restores': [late !== 'accepted' && none(await readable('nabil2', said)), late], 'new messages are unaffected': [all(back) && !!more, back] };
});

await scenario('11', 'Attacks on starting fresh', async () => {
  const checks: any = {}, a = await owner('omar'), { room, said } = await chat(a, babul, 'S11'), key = await recovery('omar'), t = await tab(); await link(t, 'omar', a);
  const s = await t.call('signed'), web = { user: s.user, device: s.device, token: s.token }, status = async (method: string, path: string, p: any) => { const r = await service(method, path, p); return r.status === 200 ? 'accepted' : r.json?.error ?? r.status; };
  const w = await status('POST', '/start-fresh', web); checks['from a linked browser'] = [w === 'phone_only', w];
  await advance(11 * 60_000); const late = await status('POST', '/start-fresh', a); checks['from a phone that signed in earlier'] = [late === 'sign_in_again', late];
  // A thief receives the SMS code, then tries to destroy the history.
  const thief = await newPhone(a, 'thief');
  const direct = await refused(native('start_fresh', { name: 'thief' })); checks['new identity without asking the service'] = [direct !== 'accepted', direct];
  const unsigned = await status('POST', '/key-changed', thief); checks['forget the old copy, before starting fresh'] = [unsigned === 'not_signed_by_owner', unsigned];
  await startFresh(thief);
  const twice = await status('POST', '/start-fresh', thief); checks['using the permission twice'] = [twice === 'sign_in_again', twice];
  const forget = await service('POST', '/key-changed', thief); checks['forget the old copy, after starting fresh'] = [forget.json?.forgotten === 0, forget.json];
  const del = await status('DELETE', '/old', thief); checks['delete the old copy'] = [del !== 'accepted', del];
  const locked = none(await readable('thief', said));
  for (const type of ['m.secret_storage.default_key', 'm.megolm_backup.v1', 'm.cross_signing.master']) await matrix('PUT', accountData(thief, type), thief, {});
  const v = (await matrix('GET', '/room_keys/version', thief)).json?.version; if (v) await matrix('DELETE', '/room_keys/version/' + v, thief);
  const copies = (await service('GET', '/old', thief)).json.copies, guess = await refused(native('restore_old', { name: 'thief', key: await recovery('attacker'), copies }));
  checks["open the old copy with another account's key"] = [guess !== 'accepted' && locked, guess];
  const strangers = (await service('GET', '/old', attacker)).json.copies.length; checks["see another account's copy"] = [strangers === 0];
  // Ten days later the owner has the number back.
  await advance(10 * DAY); const back = await newPhone(a, 'omar2'); await startFresh(back);
  await native('restore_old', { name: 'omar2', key, copies: (await service('GET', '/old', back)).json.copies });
  const r = await readable('omar2', said); checks['after all that, the owner gets the history back'] = [all(r), r]; checks['and the thief is signed out'] = [(await whoami(thief.token)).status === 401];
  await say('omar2', ['babul'], room, 'S11: it is really me');
  return checks;
});

await scenario('13', 'Messages sent while there was no working phone', async () => {
  const result = async (name: string, browser: boolean, how: 'key' | 'fresh', newKeyEach: number) => {
    const a = await owner(name), { room } = await chat(a, babul, 'S13' + name, newKeyEach), key = await recovery(name), t = browser ? await tab() : null; if (t) await link(t, name, a);
    await native('stop', { name }); // the phone falls into the river
    const lost = await say('babul', [], room, `S13 ${name}: sent after the phone was lost`); if (t) { await until(() => t.call('has', lost.body), 'browser reads it'); await wait(6000); }
    const p = await newPhone(a, name + '2');
    await wait(2000); // time for the contact's app to notice the new phone
    const between = await say('babul', [], room, `S13 ${name}: sent before the key was entered`); await wait(1000);
    if (how === 'key') await native('recover', { name: name + '2', key }); else await startFresh(p);
    const atOnce = await say('babul', [], room, `S13 ${name}: sent at the same moment`); await wait(2000);
    const after = await say('babul', [name + '2'], room, `S13 ${name}: sent afterwards`), read = async (s: Said) => all(await readable(name + '2', [s]));
    return { 'phone lost': await read(lost), 'signed in, key not entered yet': await read(between), 'the moment recovery finished': await read(atOnce), afterwards: await read(after) };
  };
  // Chat keys normally change after 100 messages, a week, or when a device leaves. A key for each message stands in for that.
  const [plain, plainNew, web, anew] = await Promise.all([result('parul', false, 'key', 100), result('sumi', false, 'key', 1), result('quazi', true, 'key', 1), result('rumi', false, 'fresh', 1)]);
  return { 'recovery key, contact still on a chat key the old phone had saved (information)': [true, plain], 'recovery key, contact has a new chat key (information)': [true, plainNew], 'the same, with a linked browser (information)': [true, web], 'started fresh (information)': [true, anew], 'messages sent afterwards can be read': [plain.afterwards && plainNew.afterwards && web.afterwards && anew.afterwards] };
});

await scenario('12', 'What the server sees', async () => {
  const dump = (d: string) => sh(`docker compose exec -T postgres pg_dump -p 55432 -h 127.0.0.1 -U postgres ${d}`), db = dump('synapse') + dump('mas') + JSON.stringify(await kept()), logs = sh('docker compose logs --no-color 2>&1');
  const forms = (s: string) => [s, s.replace(/=+$/, ''), s.replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '_')], unique = [...new Set(secrets)];
  const hits = (h: string) => unique.filter((s) => forms(s).some((f) => h.includes(f))).length;
  return { 'search works (user ID is found)': [db.includes(babul.user) && logs.length > 1000], 'databases and the copies set aside': [hits(db) === 0, { secretsSearched: unique.length, bytes: db.length }], 'logs': [hits(logs) === 0, { bytes: logs.length }] };
});

finish('pt-03'); await close(); process.exit();
