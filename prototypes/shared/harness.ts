// Small scenario runner shared by the prototypes.
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { MAS, ID, HS, whoami } from './client.ts';

const results: any[] = [];
export const sh = (c: string, env = {}) => execSync(c, { encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 });
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function up(url: string) { for (let i = 0; i < 90; i++) { try { if ((await fetch(url)).ok) return; } catch {} await wait(1000); } throw new Error('not ready: ' + url); }
export async function scenario(id: string, name: string, fn: () => Promise<Record<string, [boolean, unknown?]>>) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(id)) return; // for development
  let checks: Record<string, [boolean, unknown?]>;
  try { checks = await fn(); } catch (e: any) { checks = { 'ran without error': [false, String(e.stack ?? e).slice(0, 400)] }; }
  const pass = Object.values(checks).every(([ok]) => ok);
  results.push({ id, name, pass, checks });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}`);
  for (const [k, [ok, v]] of Object.entries(checks)) console.log(`   ${ok ? 'ok ' : 'NO '} ${k}${v === undefined ? '' : ' -> ' + JSON.stringify(v)}`);
}
// Waits until a session is refused. Synapse may briefly keep accepting one that has ended.
export async function refusedAfter(token: string, limit = 150_000) { const t = Date.now(); while (Date.now() - t < limit) { if ((await whoami(token)).status === 401) return Date.now() - t; await wait(50); } return null; }
export const ready = () => Promise.all([up(HS + '/health'), up(MAS + '/.well-known/openid-configuration'), up(ID + '/.well-known/openid-configuration')]);
export function finish(name: string) {
  writeFileSync(`.run/output/${name}.json`, JSON.stringify(results, null, 2));
  const bad = results.filter((r) => !r.pass).map((r) => r.id);
  console.log(`\n${results.length - bad.length} of ${results.length} passed${bad.length ? '; failed: ' + bad.join(', ') : ''}`);
}
