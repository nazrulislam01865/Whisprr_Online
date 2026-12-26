// A group of 256 people. SIZE=20 gives a quick trial.
import { sh, wait, scenario, finish } from '../../shared/harness.ts';
import { HS } from '../../shared/client.ts';
import { native, signIn, phone, web, roomState, event, phoneNumber, until, close, type Person } from '../../shared/setup.ts';

const SIZE = Number(process.env.SIZE ?? 256), t0 = Date.now();
const log = (m: string) => console.log(`   [${((Date.now() - t0) / 1000).toFixed(0)} s] ${m}`);
const run = Date.now().toString(36);
const babulPhone = phoneNumber();
const amina = await signIn(phoneNumber(), 'GROUPAMINA'), babul = await signIn(babulPhone, 'GROUPBABUL'), babulWeb = await signIn(babulPhone, 'GROUPWEB', 'web');
await phone('amina', amina); await phone('babul', babul);
const { key } = await native('recovery', { name: 'babul' });
const page = await web(babulWeb, { recovery: key });

// The other members get accounts from the login server's own tool, which is quicker than 254 phone logins.
const names = Array.from({ length: SIZE - 1 }, (_, i) => `m${run}${String(i).padStart(3, '0')}`); // the last one joins later
const cli = '/mas/mas-cli manage', conf = '--config /run-config/mas-auto.yaml';
const each = (cmd: string) => sh(`printf '%s\\n' ${names.join(' ')} | docker compose exec -T mas xargs -P 4 -I{} sh -c '${cmd}' 2>&1`);
each(`${cli} register-user ${conf} --yes {} >/dev/null 2>&1 || echo failed {}`); await wait(3000);
const tokens = new Map(each(`echo "{} $(${cli} issue-compatibility-token ${conf} {} D{} 2>&1 | grep -oE "mct_[A-Za-z0-9_]+" | head -1)"`).trim().split('\n').map((l) => l.trim().split(' ') as [string, string]));
log('accounts created');
const people = names.map((n) => ({ name: n, server: HS, user: `@${n}:whisprr.test`, device: 'D' + n, token: tokens.get(n) ?? '' }));
const late = names.at(-1)!, members = names.slice(0, -1), leaver = members[0], all = ['amina', 'babul', ...members];
const started = await native('start_many', { people }); log(`apps started; failed: ${JSON.stringify(started.failed).slice(0, 300)}`);

let up = 0, down = 0;
page.page.on('requestfinished', async (r) => { try { const s = await r.sizes(); up += s.requestBodySize + s.requestHeadersSize; down += s.responseBodySize + s.responseHeadersSize; } catch {} });
const stat = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return { half: s[s.length >> 1], '95%': s[Math.floor(s.length * 0.95)], last: s.at(-1) }; };
let room = '';
// Sends one message and waits until everyone in `who`, and the browser, has decrypted it.
async function send(from: 'native' | 'web', body: string, who: string[]) {
  up = 0; const at = Date.now();
  const s = from === 'native' ? await native('send', { name: 'amina', room, body }) : await page.call('send', room, body);
  const others = who.filter((n) => from === 'web' || n !== 'amina');
  const r = await native('await', { names: others, body, timeout: 120_000 }), w = from === 'web' ? {} : await page.call('await', body, 60_000);
  await wait(300);
  return { event: s.event, ok: r.missing.length === 0 && !w.missing, info: { people: others.length, missing: r.missing.length, 'send ms': s.ms, 'received ms': stat(r.at.map((x: number) => x - at)), ...(from === 'web' ? { 'browser sent KB': Math.round(up / 1024) } : {}) } };
}
const tryRead = async (name: string, id: string) => { const raw = (await event(room, id, amina)).json; try { return await native('decrypt', { name, room, event: raw }); } catch (e: any) { return { error: e.message }; } };

let first: any, joined: any;
await scenario('9a', `Group of ${SIZE}: messages from native and web`, async () => {
  room = (await native('create', { name: 'amina', invite: [babul.user, ...members.map((n) => `@${n}:whisprr.test`)], state: roomState() })).room;
  await page.call('join', room); const j = await native('join_many', { room, names: members });
  await until(async () => (await page.call('members', room)) === SIZE && (await native('members', { name: 'amina', room })).count === SIZE, 'everyone joins'); log('everyone joined');
  await wait(5000);
  first = await send('native', 'First message to the whole group', all);
  const second = await send('native', 'Second message, same key', all), w = await send('web', 'First from the browser', all), w2 = await send('web', 'Second from the browser', all);
  return { 'member count': [j.failed.length === 0, SIZE], 'native, first message': [first.ok, first.info], 'native, next message': [second.ok, second.info], 'web, first message': [w.ok, w.info], 'web, next message': [w2.ok, w2.info] };
});
log('9a done');
await scenario('9b', 'One person joins the full group, after one leaves', async () => {
  await native('leave', { name: leaver, room });
  await until(async () => (await page.call('members', room)) === SIZE - 1 && (await native('members', { name: 'amina', room })).count === SIZE - 1, 'one leaves');
  const rest = all.filter((n) => n !== leaver);
  const gone = await send('native', 'After one person left', rest), goneWeb = await send('web', 'After one person left, web', rest);
  await native('invite', { name: 'amina', room, user: `@${late}:whisprr.test` }); await native('join', { name: late, room });
  await until(async () => (await page.call('members', room)) === SIZE, 'one joins'); await wait(1500);
  const now = [...rest, late], j1 = await send('native', 'After one person joined', now), j2 = await send('web', 'After one person joined, web', now);
  const c: any = { 'native, after leaving': [gone.ok, gone.info], 'web, after leaving': [goneWeb.ok, goneWeb.info], 'native, after joining': [j1.ok, j1.info], 'web, after joining': [j2.ok, j2.info] };
  c['leaver cannot read later messages'] = [!!(await tryRead(leaver, gone.event)).error && !!(await tryRead(leaver, goneWeb.event)).error];
  c['leaver could read earlier ones'] = [!!(await tryRead(leaver, first.event)).body];
  c['newcomer cannot read earlier messages'] = [!!(await tryRead(late, first.event)).error && !!(await tryRead(late, goneWeb.event)).error];
  c['newcomer can read new ones'] = [!!(await tryRead(late, j1.event)).body];
  return c;
});
log('9b done'); log('server memory: ' + sh("docker stats --no-stream --format '{{.Name}} {{.MemUsage}} {{.CPUPerc}}' | grep -E 'synapse|postgres'").trim().replaceAll('\n', '; '));
await close();
finish('pt-01-group');
