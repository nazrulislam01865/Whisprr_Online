// Steps for losing and recovering a phone, shared by the scenarios.
import { HS, ID, http } from '../../shared/client.ts';
import { sh } from '../../shared/harness.ts';
import { native, signIn, phone, roomState, phoneNumber, type Person } from '../../shared/setup.ts';

export type Owner = Person & { name: string; number: string };
export const secrets: string[] = []; // everything the server must never see
export const refused = (p: Promise<any>) => p.then(() => 'accepted', (e) => String(e.message).slice(0, 160));

// A first phone. Every account gets a locked key copy, even without recovery (D-25).
export async function owner(name: string): Promise<Owner> {
  const number = phoneNumber(), p = await signIn(number, name.toUpperCase() + 'PHONE1');
  await phone(name, p); await native('backup', { name });
  return { ...p, name, number };
}
// Signs in again with an SMS code on an empty phone. It starts without any keys.
let phones = 1;
export async function newPhone(o: Owner, name: string, start = true): Promise<Owner> {
  const p = await signIn(o.number, `${o.name.toUpperCase().slice(0, 8)}NEW${++phones}`);
  if (start) await phone(name, p, { sign: false });
  return { ...p, name, number: o.number };
}
export async function recovery(name: string) { const { key } = await native('recovery', { name }); secrets.push(key, key.replaceAll(' ', '')); return key as string; }
export async function replaceKey(name: string, op = 'replace_key') { const { key } = await native(op, { name }); secrets.push(key, key.replaceAll(' ', '')); return key as string; }

export type Said = { id: string; body: string };
export async function say(from: string, to: string[], room: string, body: string): Promise<Said> {
  const { event } = await native('send', { name: from, room, body });
  secrets.push(body);
  if (to.length) { const r = await native('await', { names: to, body }); if (r.missing.length) throw new Error(`"${body}" did not reach ${r.missing}`); }
  return { id: event, body };
}
// A chat with a few messages each way, saved in the key copies.
export async function chat(a: Owner, b: Owner, label: string, newKeyEach = 100) {
  const state: any = roomState(); state[0].content.rotation_period_msgs = newKeyEach;
  const { room } = await native('create', { name: a.name, invite: [b.user], direct: true, state });
  await native('join', { name: b.name, room });
  const said: Said[] = [];
  for (let i = 1; i <= 3; i++) { said.push(await say(a.name, [b.name], room, `${label}: question ${i} from ${a.name}`)); said.push(await say(b.name, [a.name], room, `${label}: answer ${i} from ${b.name}`)); }
  for (const p of [a, b]) await native('backup_done', { name: p.name });
  return { room: room as string, said };
}
// Which of these messages does the phone show, with the right text?
export async function readable(name: string, said: Said[]) {
  await native('load_history', { name });
  const got = new Map((await native('messages', { name })).map((m: any) => [m.id, m.body]));
  return { shown: said.filter((s) => got.get(s.id) === s.body).length, of: said.length, present: said.filter((s) => got.has(s.id)).length };
}
export const all = (r: { shown: number; of: number }) => r.shown === r.of;
export const none = (r: { shown: number; of: number; present: number }) => r.shown === 0 && r.present === r.of; // there, but locked
export const smsCount = () => Number(sh('docker compose logs --no-color identity | grep -c code_sent || true'));

export const sql = (q: string) => sh(`docker compose exec -T postgres psql -p 55432 -h 127.0.0.1 -U postgres synapse -tA -c "${q}"`).trim();
// What someone with a copy of the server's database holds about one account.
export function serverCopy(p: Person) {
  const data: any = {};
  for (const l of sql(`select json_build_object('t', account_data_type, 'c', content::json) from account_data where user_id='${p.user}'`).split('\n').filter(Boolean)) { const { t, c } = JSON.parse(l); data[t] = c; }
  const versions = sql(`select json_build_object('version', version::text, 'key', auth_data::json->>'public_key') from e2e_room_keys_versions where user_id='${p.user}' and deleted=0 order by version`).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { data, versions, keys: Number(sql(`select count(*) from e2e_room_keys where user_id='${p.user}'`)) };
}
// Tries a recovery key directly against that data, ignoring every rule in the apps.
export async function tryKey(key: string, copy: ReturnType<typeof serverCopy>, versions = copy.versions) {
  const r = await native('try_key', { name: 'attacker', key, data: copy.data });
  return { opens: r.opens as string[], opensKeyCopy: r.backup.some((b: any) => versions.some((v) => v.key === b.auth_data.public_key)) };
}
export const service = (method: string, path: string, p: Person) => http(method, ID + '/v1/recovery' + path, undefined, p.token);
export const kept = async () => (await http('GET', ID + '/test/kept')).json;
export const advance = (ms: number) => http('GET', ID + '/test/advance?ms=' + ms);
export const DAY = 86_400_000;

// "Start without old messages" in the app: ask the service, make a new identity and key copy.
export async function startFresh(p: Owner) {
  const r = await service('POST', '/start-fresh', p);
  if (r.status !== 200) throw new Error('start fresh: ' + r.text);
  await native('start_fresh', { name: p.name });
  return r.json;
}
export const matrix = (method: string, path: string, p: Person, body?: unknown) => http(method, HS + '/_matrix/client/v3' + path, body, p.token);
export const accountData = (p: Person, type: string) => `/user/${encodeURIComponent(p.user)}/account_data/${type}`;
