// A service with a real database, and simple stand-ins for the login and message servers.
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import pg from 'pg';
import type { Context } from '../src/context.ts';
import { connect, migrate } from '../src/db.ts';
import { PhoneVault } from '../src/secrets.ts';
import { buildServer } from '../src/server.ts';

const ADMIN = process.env.TEST_DATABASE ?? 'postgresql://postgres:test@127.0.0.1:55433/postgres';
export const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

export async function service(options: { dailyLimit?: number } = {}) {
  const name = 'test_' + randomBytes(6).toString('hex'), admin = new pg.Client(ADMIN);
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(ADMIN); url.pathname = '/' + name;

  const sent: { phone: string; code: string }[] = [], logs: string[] = [];
  let time = Date.parse('2026-12-26T10:00:00Z');
  // name -> sessions; token "phone:<name>:<device>" or "web:<name>:<device>"
  const sessions: { id: string; name: string; client: string; device: string }[] = [], browserSessions = new Map<string, number>();
  const matrix = new Map<string, any>(); // "GET path" -> answer, or a function of the session
  const acts: { name: string; scope: string }[] = [];

  const ctx: Context = {
    config: {
      publicUrl: 'http://localhost:9000', loginUrl: 'http://localhost:8080', loginAdminUrl: '', matrixUrl: '', serverName: 'whisprr.test',
      clients: { android: 'android', web: 'web' }, loginAdmin: { id: '', secret: '' },
      provider: { callback: 'http://localhost:8080/upstream/callback/x', secret: 's'.repeat(32), cookieKey: 'c'.repeat(32), jwk: { ...generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }), use: 'sig', alg: 'ES256' } },
      database: url.href, phoneKey: randomBytes(32).toString('hex'), sms: { kind: 'file', path: '', dailyLimit: options.dailyLimit ?? 1000 },
    },
    db: connect(url.href),
    login: {
      sessions: async (n, client) => sessions.filter((s) => s.name === n && s.client === client).map((s) => ({ id: s.id, device: s.device, lastActive: '2026-12-26T10:00:00Z' })),
      endSession: async (id) => { sessions.splice(sessions.findIndex((s) => s.id === id), 1); },
      endBrowserSessions: async (n) => { const c = browserSessions.get(n) ?? 0; browserSessions.delete(n); return c; },
      actAs: async (n, scope, work) => { acts.push({ name: n, scope }); return work('as:' + n); },
    },
    messages: {
      whoami: async (a) => { const [client, n, device] = a.replace('Bearer ', '').split(':'); return sessions.some((s) => s.name === n && s.device === device && s.client === (client === 'web' ? 'web' : 'android')) ? { name: n!, device: device! } : null; },
      request: async (token, method, path) => { const answer = matrix.get(`${method} ${path}`) ?? matrix.get(`${method} ${path.split('?')[0]}`); return (typeof answer === 'function' ? answer(token) : answer) ?? null; },
    },
    sms: { send: async (phone, code) => { sent.push({ phone, code }); } },
    vault: undefined as any,
    now: () => new Date(time),
    log: (event, extra) => { logs.push(JSON.stringify({ event, ...extra })); },
  };
  ctx.vault = new PhoneVault(ctx.config.phoneKey);
  await migrate(ctx.db);
  const app = buildServer(ctx);

  const call = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, token?: string, network = '203.0.113.1') => {
    const r = await app.inject({ method, url: path, payload: body as any, headers: { ...(Buffer.isBuffer(body) ? { 'content-type': 'image/jpeg' } : {}), 'x-forwarded-for': network, ...(token ? { authorization: 'Bearer ' + token } : {}) } });
    return { status: r.statusCode, body: r.headers['content-type']?.toString().includes('json') ? r.json() : r.body, bytes: r.rawPayload, headers: r.headers };
  };
  return {
    ctx, app, call, sent, logs, sessions, browserSessions, matrix, acts,
    advance: (ms: number) => { time += ms; },
    /** Gets a ticket for a number, as the app does. */
    async ticket(phone: string, challenge = challengeOf('v'.repeat(43))) {
      await call('POST', '/v1/registration/code', { phone });
      return (await call('POST', '/v1/registration/verify', { phone, code: sent.at(-1)!.code, challenge })).body.ticket as string;
    },
    signIn(n: string, client: 'android' | 'web', device: string) { sessions.push({ id: `${client}-${device}`, name: n, client, device }); return `${client === 'web' ? 'web' : 'phone'}:${n}:${device}`; },
    /** A new account with its phone. Returns the phone's session. */
    async person(phone: string) {
      await this.ticket(phone);
      const { matrix_name } = (await ctx.db.query('SELECT matrix_name FROM accounts WHERE phone_lookup = $1', [ctx.vault.lookup('phone', phone)])).rows[0];
      return this.signIn(matrix_name, 'android', 'P' + phone.slice(-4));
    },
    accountName: async () => (await ctx.db.query('SELECT matrix_name FROM accounts ORDER BY created_at LIMIT 1')).rows[0].matrix_name as string,
    async close() { await app.close(); await ctx.db.end(); await admin.query(`DROP DATABASE ${name} WITH (FORCE)`); await admin.end(); },
  };
}
