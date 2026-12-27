// Runs on the computer during phone tests. Plays the contact, reads out simulated SMS codes, serves the browser page
// and can cut the connection. The phone reaches it through the USB cable only.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { Friend, lastCode } from './friend.ts';

// For the emulator, a program plays the person at the computer: BROWSER=1 opens the page in a real browser.
const page = process.env.BROWSER ? await (createRequire(import.meta.url)('playwright') as any).chromium.launch({ handleSIGTERM: false }).then((b: any) => b.newPage()) : undefined;
process.chdir(import.meta.dirname);
mkdirSync('.run/web/pkg', { recursive: true });
await build({ entryPoints: ['web/app.js'], bundle: true, format: 'esm', platform: 'browser', target: 'es2022', outfile: '.run/web/app.js', define: { global: 'globalThis' }, logLevel: 'error' });
copyFileSync('web/index.html', '.run/web/index.html');
copyFileSync('node_modules/@matrix-org/matrix-sdk-crypto-wasm/pkg/matrix_sdk_crypto_wasm_bg.wasm', '.run/web/pkg/matrix_sdk_crypto_wasm_bg.wasm');
const files: Record<string, string> = { '/': 'index.html', '/app.js': 'app.js', '/pkg/matrix_sdk_crypto_wasm_bg.wasm': 'pkg/matrix_sdk_crypto_wasm_bg.wasm' };
const types: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript', wasm: 'application/wasm' };
createServer((req, res) => {
  const f = files[new URL(req.url!, 'http://x').pathname];
  if (!f) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[f.split('.').at(-1)!]! }).end(readFileSync('.run/web/' + f));
}).listen(9999, '127.0.0.1');

const friends = new Map<string, Friend>();
const friend = (user: string) => friends.get(user) ?? (() => { throw new Error('unknown friend'); })();
const actions: Record<string, (b: any) => unknown> = {
  code: ({ phone }) => ({ code: lastCode(phone) }),
  friend: async (options) => { const f = await Friend.create(options); friends.set(f.user, f); return { user: f.user, username: f.username }; },
  ask: async ({ user, about, text }) => ({ room: await friend(user).ask(about, text) }),
  requests: ({ user }) => ({ room: friend(user).requests().at(-1) ?? '' }),
  told_user: ({ user, room }) => ({ other: friend(user).other(room) }),
  join: async ({ user, room }) => { await friend(user).join(room); return {}; },
  tell: async ({ user, room, what }) => { await friend(user).tell(room, what); return {}; },
  told: ({ user, room, about }) => ({ arrived: friend(user).arrived[room] ?? 0, read: friend(user).hasRead(room, about) }),
  joined: async ({ user, room }) => { await friend(user).joined(room); return {}; },
  send: async ({ user, room, texts }) => { await friend(user).send(room, texts); return {}; },
  sendLater: ({ user, room, texts, seconds }) => { setTimeout(() => friend(user).send(room, texts).then(() => console.log('Delayed message sent.'), (e) => console.log('Delayed message failed:', e.message)), seconds * 1000); return {}; },
  seen: ({ user, room }) => ({ messages: friend(user).seen.filter((s) => s.room === room) }),
  status: ({ user, about }) => friend(user).status(about),
  accept: async ({ user, about }) => { await friend(user).accept(about); return {}; },
  network: ({ on }) => { execFileSync('docker', ['compose', on ? 'unpause' : 'pause', 'gateway'], { cwd: '../../services/matrix', stdio: 'ignore' }); return {}; },
  browser: async ({ number, open, approve }) => {
    if (!page) throw new Error('start the helper with BROWSER=1');
    // The approval page normally opens on the phone. An emulator without a browser borrows this one, with its own cookies.
    if (approve) await (await (await page.context().browser().newContext()).newPage()).goto(approve);
    if (open) { await page.goto('http://localhost:9999/'); await page.waitForFunction(() => (window as any).qr); }
    if (number) { await page.fill('#number', number); await page.click('#check button'); }
    return page.evaluate(() => { const w = window as any; return { step: w.step, qr: w.qr, rows: w.rows(), status: document.getElementById('status')!.textContent }; });
  },
  report: ({ text }) => { writeFileSync('.run/report.txt', text); console.log('\n' + text + '\nSaved in tools/phone-tests/.run/report.txt'); return {}; },
};
createServer(async (req, res) => {
  const out = (status: number, body: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  try {
    let text = ''; for await (const c of req) text += c;
    // Web pages cannot send this content type here without permission, so a site open on this computer cannot use it.
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return out(404, {});
    const action = Object.hasOwn(actions, req.url!.slice(1)) ? actions[req.url!.slice(1)] : undefined;
    out(action ? 200 : 404, action ? await action(JSON.parse(text)) : {});
  } catch (e) { console.log(req.url, (e as Error).message); out(500, { error: { code: 'helper', message: (e as Error).message } }); }
}).listen(9100, '127.0.0.1', () => console.log('Helper ready.'));
