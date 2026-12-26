// Starts the native program, serves the prototype's web page, and offers short helpers to the scenarios.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname } from 'node:path';
import { chromium, HS, MAS, login, http } from './client.ts'; // also moves into prototypes/shared
import { ready, sh } from './harness.ts';

const dist = process.env.WEB ?? dirname(process.argv[1]) + '/../web/dist'; // each prototype has its own page
await ready();
export const browser = await chromium.launch();
export const store = sh('mktemp -d').trim();

// Starts one copy of the native program. Most scenarios share a single copy.
export function program() {
  const child = spawn(process.env.NATIVE ?? import.meta.dirname + '/native/target/debug/native-client', { stdio: ['pipe', 'pipe', 'inherit'] });
  const open = new Map<number, [(v: any) => void, (e: Error) => void]>();
  let n = 0;
  createInterface({ input: child.stdout }).on('line', (l) => {
    const r = JSON.parse(l), w = open.get(r.id);
    if (!w) return;
    open.delete(r.id); 'error' in r ? w[1](new Error(r.error)) : w[0](r.ok);
  });
  const gone = new Promise<void>((ok) => child.on('exit', () => { for (const [, no] of open.values()) no(new Error('native program stopped')); ok(); }));
  const call = (op: string, args: object = {}): Promise<any> => new Promise((yes, no) => { open.set(++n, [yes, no]); child.stdin.write(JSON.stringify({ ...args, op, id: n }) + '\n'); });
  return { call, kill: () => { child.kill('SIGKILL'); return gone; } };
}
const main = program();
export const native = main.call;

// Strict page rules, as planned for the real web app. The encryption module needs 'wasm-unsafe-eval'.
export const CSP = `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' ${HS} ${MAS} http://localhost:8009; object-src 'none'; base-uri 'none'`;
const types: any = { html: 'text/html', js: 'text/javascript', wasm: 'application/wasm' };
const site = createServer((q, r) => {
  const p = q.url === '/' ? '/index.html' : q.url!;
  try { const b = readFileSync(dist + p.replaceAll('..', '')); r.writeHead(200, { 'content-type': types[p.split('.').pop()!], 'content-security-policy': CSP }); r.end(b); } catch { r.writeHead(404).end(); }
}).listen(9999, '127.0.0.1');

export type Person = { user: string; device: string; token: string };
let phones = Math.floor(Date.now() / 250) % 9000; // new invented numbers, not repeated within half an hour
export const phoneNumber = () => `+880180000${String(1000 + phones++).slice(-4)}`;
export async function signIn(phone: string, device: string, kind: 'android' | 'web' = 'android'): Promise<Person> {
  const c = await browser.newContext();
  const s = await login(c, phone, device, { kind, tap: kind === 'web' }); // linking a browser always asks await c.close();
  return { user: s.user, device: s.device, token: s.access };
}
export const phone = (name: string, p: Person, extra: object = {}) => native('start', { name, server: HS, ...p, store: `${store}/${name}`, ...extra });
export async function web(p: Person, options: object = {}, context?: any) {
  context ??= await browser.newContext();
  const page = await context.newPage(), problems: string[] = [];
  page.on('pageerror', (e: Error) => problems.push(e.message));
  page.on('console', (m: any) => { if (/Content.Security.Policy/i.test(m.text())) problems.push(m.text()); });
  await page.goto('http://localhost:9999/'); await page.waitForFunction('window.chat');
  const call = (f: string, ...a: any[]): Promise<any> => page.evaluate(([f, a]: any) => (window as any).chat[f](...a), [f, a]);
  const state = await call('start', { server: HS, ...p, ...options });
  return { call, page, context, problems, state };
}
export const roomState = (visibility = 'joined') => [
  { type: 'm.room.encryption', state_key: '', content: { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_msgs: 100, rotation_period_ms: 604800000 } },
  { type: 'm.room.history_visibility', state_key: '', content: { history_visibility: visibility } }];
export const event = (room: string, id: string, p: Person) => http('GET', `${HS}/_matrix/client/v3/rooms/${encodeURIComponent(room)}/event/${encodeURIComponent(id)}`, undefined, p.token);
export async function close() { await main.kill(); site.close(); await browser.close(); sh(`rm -rf '${store}'`); }
export const until = async (f: () => Promise<boolean>, what: string) => { for (let i = 0; i < 200; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error('timed out: ' + what); };
