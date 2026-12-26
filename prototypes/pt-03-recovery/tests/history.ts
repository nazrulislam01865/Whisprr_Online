// Scenario 2: a large history returns on a new phone. COUNT messages in 20 chats.
import { sh, scenario, finish } from '../../shared/harness.ts';
import { native, roomState, close } from '../../shared/setup.ts';
import { owner, newPhone, recovery, serverCopy } from './steps.ts';

const COUNT = Number(process.env.COUNT ?? 10_000), CHATS = 20, each = Math.ceil(COUNT / CHATS / 2);
const text = (label: string, n: number) => `${label} #${n} নমস্কার, see you at the market at ${n % 24}:${String(n % 60).padStart(2, '0')} 🙂`;
await scenario('2', `Large history: ${each * 2 * CHATS} messages in ${CHATS} chats`, async () => {
  const a = await owner('amina'), friends = await Promise.all(['bela', 'chand', 'dipu', 'esha'].map(owner)), expected = new Map<string, string>(), start = Date.now();
  await Promise.all(friends.map(async (f, k) => {
    for (let c = k; c < CHATS; c += friends.length) {
      const room = (await native('create', { name: 'amina', invite: [f.user], direct: true, state: roomState() })).room; await native('join', { name: f.name, room });
      for (const [x, y] of [['amina', f.name], [f.name, 'amina']]) { const body = `hello ${c} from ${x}`; const { event } = await native('send', { name: x, room, body }); expected.set(event, body); await native('await', { names: [y], body }); }
      await Promise.all(['amina', f.name].map(async (name, i) => {
        const label = `chat ${c} ${name}`, { events } = await native('send_many', { name, room, label, from: i, step: 2, count: each });
        events.forEach((id: string, n: number) => expected.set(id, text(label, i + n * 2)));
      }));
      await native('await', { names: ['amina'], body: text(`chat ${c} ${f.name}`, 1 + (each - 1) * 2), timeout: 60_000 });
    }
  }));
  await native('backup_done', { name: 'amina' });
  const written = Math.round((Date.now() - start) / 1000), key = await recovery('amina'), { keys } = serverCopy(a); await native('stop', { name: 'amina' });
  await newPhone(a, 'amina2'); const t = Date.now(); await native('recover', { name: 'amina2', key }); const accepted = Date.now() - t, r = await native('load_history', { name: 'amina2' });
  const got = new Map<string, string>((await native('messages', { name: 'amina2' })).map((m: any) => [m.id, m.body]));
  const wrong = [...expected].filter(([id, body]) => got.get(id) !== body).length;
  return { 'every message returned with the right text': [wrong === 0 && got.size === expected.size, { expected: expected.size, got: got.size, wrong }], 'time to accept the key': [true, accepted + ' ms'], 'time to load everything': [true, r.ms + ' ms'], 'chat keys in the copy': [true, keys], 'time to write the test messages': [true, written + ' s'] };
});
finish('pt-03-history'); await close(); process.exit();
