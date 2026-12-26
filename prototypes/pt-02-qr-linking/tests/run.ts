import { request } from 'node:http';
import { cfg, HS, ID, MAS, http, whoami } from '../../shared/client.ts';
import { sh, wait, scenario, finish } from '../../shared/harness.ts';
import { browser, native, signIn, phone, roomState, phoneNumber, close } from '../../shared/setup.ts';
import { tab, show, scan, visit, link, service } from './linking.ts';

const amina = await signIn(phoneNumber(), 'AMINAPHONE'), babul = await signIn(phoneNumber(), 'BABULPHONE'), chitra = await signIn(phoneNumber(), 'CHITRAPHONE');
for (const [n, p] of Object.entries({ amina, babul, chitra })) { await phone(n, p); await native('backup', { name: n }); }
const { key } = await native('recovery', { name: 'amina' }); // Babul skips the recovery key
const smsCount = () => Number(sh("docker compose logs --no-color identity | grep -c code_sent || true"));
const secrets: string[] = [key];
const deep = (v: any): string[] => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(deep) : [];

// Some earlier conversation, so that there is history to load.
const chat = (await native('create', { name: 'amina', invite: [babul.user], direct: true, state: roomState() })).room;
await native('join', { name: 'babul', room: chat });
await native('send', { name: 'amina', room: chat, body: 'Said before any browser was linked' });
await native('await', { names: ['babul'], body: 'Said before any browser was linked' });
for (const n of ['amina', 'babul']) await native('backup_done', { name: n });

let first: any;
for (const [id, name, p, title] of [['1', 'amina', amina, 'Browser linked by QR code'], ['2', 'babul', babul, 'Same, for someone who skipped recovery']] as const)
  await scenario(id, title, async () => {
    const before = smsCount(), t = await tab(), l = await link(t, name, p), s = await t.call('signed');
    if (id === '1') first = { t, l, s };
    secrets.push(...deep(await t.call('secrets')).filter((x) => x.length > 40 && !/^m\./.test(x)));
    await t.call('startHistory'); for (let i = 0; i < 100 && !(await t.call('state')).history?.finished; i++) await wait(100);
    const reply = `Typed in ${name}'s browser`; await t.call('send', chat, reply);
    const other = name === 'amina' ? 'babul' : 'amina';
    const list = await service('GET', '', p);
    return { 'the code can be read back from the picture': [(await t.call('state')).qrMatches], 'signed in to the right account': [s.user === p.user], 'browser is signed by its owner': [s.ready && s.self], 'key backup is active': [!!s.backup],
      'no taps on the approval pages': [l.visit.granted, l.visit.shown], 'no new SMS code': [smsCount() === before], 'phone stays signed in': [(await whoami(p.token)).status === 200],
      'message from before linking can be read': [await t.call('has', 'Said before any browser was linked')], 'message from the browser arrives': [(await native('await', { names: [other], body: reply })).missing.length === 0],
      'phone lists the browser': [list.json.browsers.some((b: any) => b.device === s.device)], 'no page errors': [t.problems.length === 0, t.problems], 'time without the person': [true, l.ms + ' ms'] };
  });

await scenario('3', 'Expired, reused and declined codes', async () => {
  const t = await tab(), old = await show(t), again = await native('link_scan', { name: 'amina', qr: first.l.qr }).then(() => 'accepted', (e) => e.message);
  await scan(t, 'amina', old);
  const declined = await native('link_finish', { name: 'amina', approve: false }).then(() => 'accepted', (e) => e.message);
  await t.reach('failed').catch(() => {}); const s = await t.call('state');
  const t2 = await tab(), stale = await show(t2); await wait(63_000);
  const late = await native('link_scan', { name: 'amina', qr: stale }).then(() => 'accepted', (e) => e.message);
  const s2 = await t2.call('state');
  const checks: any = { 'code already used': [again !== 'accepted', again], 'declined on the phone': [declined !== 'accepted' && s.step === 'failed', [declined, s.error]], 'code over a minute old': [late !== 'accepted', late], 'browser shows a new code by itself': [s2.codes > 1 && s2.qr !== stale, { codes: s2.codes }] };
  const { uri } = await scan(t2, 'amina', (await t2.call('state')).qr), a = await service('POST', '/approve', amina, { uri }), v = await visit(a.json.url);
  await native('link_finish', { name: 'amina', approve: true }); await t2.reach('linked'); await service('POST', '/complete', amina);
  checks['the new code works'] = [v.granted && (await t2.call('signed')).self];
  await t2.call('logout');
  return checks;
});

await scenario('4', 'Attacks on linking', async () => {
  const checks: any = {};
  const count = async () => (await service('GET', '', babul)).json.browsers.length, before = await count();
  // A code whose key was changed: the phone would talk to someone else.
  const t = await tab(), qr = await show(t), b = Buffer.from(qr, 'base64'); b[20] ^= 1;
  const swapped = await Promise.race([native('link_scan', { name: 'babul', qr: b.toString('base64') }).then(() => 'accepted', (e) => e.message), wait(15_000).then(() => 'no answer')]);
  checks['code with a changed key'] = [swapped !== 'accepted', swapped];
  // A stranger writes into the public mailbox used for linking, before or after the browser looks there.
  // The phone may fail, or reach the real browser. Matching digits prove that both ends share one secret.
  for (const [label, delay] of [['just before the phone', 0], ['and the browser reads it first', 6000]] as const) {
    const t2 = await tab(), qr2 = await show(t2), address = Buffer.from(qr2, 'base64').toString('latin1').match(/http:\/\/localhost:8008[\w/.-]+/)![0];
    const box = await fetch(address), put = await fetch(address, { method: 'PUT', headers: { 'content-type': 'text/plain', 'if-match': box.headers.get('etag')! }, body: 'garbage from a stranger' });
    await wait(delay);
    const phoneSide = await Promise.race([native('link_scan', { name: 'babul', qr: qr2 }), wait(10_000).then(() => ({ error: 'no answer' }))]).catch((e) => ({ error: e.message }));
    let browserSide: any = null; if (phoneSide.check) { await t2.reach('check').catch(() => {}); browserSide = await t2.call('checkCode'); }
    checks[`stranger writes into the linking mailbox ${label}`] = [put.status === 202 && (phoneSide.error ? true : phoneSide.check === browserSide), phoneSide.error ? { phone: phoneSide.error, codesShown: (await t2.call('state')).codes } : { phone: phoneSide.check, browser: browserSide }];
    await t2.page.close();
  }
  // From here, a code that Babul has scanned but not approved.
  const t3 = await tab(), { uri } = await scan(t3, 'babul', await show(t3));
  const copied = await visit(uri); checks['copied approval address'] = [!copied.granted && !copied.waiting, copied.text];
  checks['approval without being signed in'] = [(await http('POST', ID + '/v1/links/approve', { uri })).status === 401];
  checks['approval by a linked browser'] = [(await service('POST', '/approve', (await first.t.call('signed')), { uri })).status === 403];
  checks['address of another site'] = [(await service('POST', '/approve', babul, { uri: 'https://evil.example/link?code=ABC' })).status === 400];
  // A ticket approves one code only. Chitra's browser waits with a different code.
  const t4 = await tab(), other = await scan(t4, 'chitra', await show(t4));
  const a = await service('POST', '/approve', babul, { uri }), c = await browser.newContext();
  const mine = await visit(a.json.url, c), theirs = await visit(other.uri, c);
  checks['same phone browser, a code that was not approved'] = [!theirs.granted && theirs.waiting, 'stops at the warning page'];
  checks['the approved code still works'] = [mine.granted];
  checks['ticket used twice'] = [!(await visit(a.json.url)).granted];
  await native('link_finish', { name: 'babul', approve: true }); await t3.reach('linked'); await service('POST', '/complete', babul);
  const after = await visit(other.uri, c); checks['after linking, the phone browser is signed out again'] = [!after.granted && !after.waiting, after.text];
  checks['the other browser got nothing'] = [(await t4.call('state')).step === 'approving'];
  await native('link_finish', { name: 'chitra', approve: false }).catch(() => {});
  checks['exactly one new browser'] = [(await count()) === before + 1, [before, await count()]];
  await c.close(); await t3.call('logout');
  return checks;
});

await scenario('5', 'What the server sees while linking', async () => {
  const dump = (d: string) => sh(`docker compose exec -T postgres pg_dump -p 55432 -h 127.0.0.1 -U postgres ${d}`), db = dump('synapse') + dump('mas'), logs = sh('docker compose logs --no-color 2>&1');
  const forms = (s: string) => [s, s.replace(/=+$/, ''), s.replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '_'), s.replaceAll(' ', '')];
  const hits = (h: string) => secrets.filter((s) => forms(s).some((f) => h.includes(f))).length;
  return { 'search works (browser name is found)': [db.includes(first.s.device)], 'databases': [hits(db) === 0, { secretsSearched: secrets.length, bytes: db.length }], 'logs': [hits(logs) === 0, { bytes: logs.length }] };
});

await scenario('12', 'A stranger opens many QR sessions', async () => {
  // The stranger uses another network address (127.0.0.2).
  const post = (port: number) => new Promise<number>((ok, no) => { const r = request({ host: '127.0.0.1', port, localAddress: '127.0.0.2', method: 'POST', path: '/_matrix/client/unstable/org.matrix.msc4108/rendezvous', headers: { 'content-type': 'text/plain', 'content-length': 0 } }, (x) => { x.resume(); ok(x.statusCode!); }); r.on('error', no); r.end(); });
  const attempt = async (server: string, port: number) => {
    const t = await tab(), qr = await show(t, server), codes = await Promise.all(Array.from({ length: 250 }, () => post(port)));
    const result = await Promise.race([native('link_scan', { name: 'chitra', qr }).then(() => 'works', (e) => e.message), wait(10_000).then(() => 'no answer')]);
    await t.page.close();
    return { opened: codes.filter((c) => c === 201).length, refused: codes.filter((c) => c === 429).length, result };
  };
  const open = await attempt(HS, 8008); await wait(61_000); // let the stranger's sessions expire
  const limited = await attempt('http://localhost:8009', 8009);
  return { "without a limit, someone else's waiting code (information)": [true, open], 'with a limit at the gateway, it still works': [limited.result === 'works' && limited.refused === 240, limited] };
});

await scenario('13', 'Two people write first at the same moment', async () => {
  const result = async (atOnce: boolean) => {
    const names = atOnce ? ['meet1', 'meet2'] : ['calm1', 'calm2'], [a, b] = [await signIn(phoneNumber(), names[0].toUpperCase() + 'PHONE'), await signIn(phoneNumber(), names[1].toUpperCase() + 'PHONE')];
    await phone(names[0], a); await phone(names[1], b);
    const room = (await native('create', { name: names[0], invite: [b.user], direct: true, state: roomState() })).room; await native('join', { name: names[1], room });
    await wait(1500);
    if (atOnce) await native('pause', { name: names[0] });          // the first person's connection drops
    await native('send', { name: names[1], room, body: 'First message' });
    await native('send', { name: names[0], room, body: 'Written at the same moment' });
    await native('await', { names: [names[1]], body: 'Written at the same moment' });
    await native('send', { name: names[1], room, body: 'Second message' });
    if (atOnce) await native('resume', { name: names[0] });         // both keys now arrive together
    const read = async (body: string) => (await native('await', { names: [names[0]], body, timeout: 5000 })).missing.length === 0;
    return { second: await read('Second message'), first: await read('First message') };
  };
  const calm = await result(false), busy = await result(true);
  return { 'one after the other: both messages can be read': [calm.first && calm.second], 'at the same moment: second message can be read': [busy.second], 'at the same moment: first message can be read (known library fault)': [busy.first] };
});
await close();
finish('pt-02-linking');
