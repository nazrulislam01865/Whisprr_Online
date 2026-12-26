// Phone number, SMS code and one-time login ticket (ADR-15, BR-01, BR-02).
import { timingSafeEqual } from 'node:crypto';
import { later, type Context } from './context.ts';
import { inTransaction } from './db.ts';
import { Refused } from './errors.ts';
import { keepOldBackup } from './recovery.ts';
import { hashToken, newMatrixName, newSmsCode, newToken } from './secrets.ts';

const CODE_LASTS = 5 * 60_000, RESEND_AFTER = 60_000, MAX_TRIES = 5;
const PER_NUMBER_HOUR = 5, PER_NETWORK_HOUR = 100; // many mobile users share one address
const TICKET_LASTS = 60_000, FRESH_LASTS = 10 * 60_000;

/** International format. Bangladesh only for now; other countries are added here (FR-ACC-13). */
export function readPhone(input: unknown): string {
  const phone = String(input ?? '').replace(/[\s()-]/g, '');
  if (!/^\+8801[3-9]\d{8}$/.test(phone)) throw new Refused(400, 'invalid_number', 'Please check the phone number.');
  return phone;
}

export async function requestCode(ctx: Context, input: { phone?: unknown }, network: string) {
  const phone = readPhone(input.phone), now = ctx.now(), code = newSmsCode();
  const who = ctx.vault.lookup('phone', phone), where = ctx.vault.lookup('network', network);
  await inTransaction(ctx.db, async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(7302)'); // counts must not race
    const count = async (filter: string, value: unknown[]) =>
      (await tx.query(`SELECT count(*)::int n, max(sent_at) last, min(sent_at) first FROM sms_sends WHERE ${filter}`, value)).rows[0];
    const hourAgo = new Date(now.getTime() - 3_600_000), dayAgo = new Date(now.getTime() - 86_400_000);
    const mine = await count('phone_lookup = $1 AND sent_at > $2', [who, hourAgo]);
    const wait = (from: Date, ms: number) => Math.ceil((from.getTime() + ms - now.getTime()) / 1000);
    if (mine.last && wait(mine.last, RESEND_AFTER) > 0) throw new Refused(429, 'resend_too_soon', 'Please wait before asking for another code.', { retryAfter: wait(mine.last, RESEND_AFTER) });
    if (mine.n >= PER_NUMBER_HOUR) throw new Refused(429, 'too_many_codes', 'Too many codes were requested. Please try again later.', { retryAfter: wait(mine.first, 3_600_000) });
    if ((await count('network_lookup = $1 AND sent_at > $2', [where, hourAgo])).n >= PER_NETWORK_HOUR) throw new Refused(429, 'too_many_codes', 'Too many codes were requested. Please try again later.', { retryAfter: 600 });
    if ((await count('sent_at > $1', [dayAgo])).n >= ctx.config.sms.dailyLimit) {
      ctx.log('sms_daily_limit_reached');
      throw new Refused(503, 'sms_unavailable', 'Codes cannot be sent right now. Please try again later.');
    }
    await tx.query('INSERT INTO sms_sends VALUES ($1, $2, $3)', [who, where, now]);
    await tx.query(`INSERT INTO sms_codes VALUES ($1, $2, 0, $3)
      ON CONFLICT (phone_lookup) DO UPDATE SET code_hash = excluded.code_hash, tries = 0, expires_at = excluded.expires_at`, [who, ctx.vault.code(phone, code), later(ctx, CODE_LASTS)]);
  });
  await ctx.sms.send(phone, code);
  ctx.log('sms_sent');
  return { resendAfter: RESEND_AFTER / 1000, expiresIn: CODE_LASTS / 1000 };
}

export async function verifyCode(ctx: Context, input: { phone?: unknown; code?: unknown; challenge?: unknown }) {
  const phone = readPhone(input.phone), challenge = String(input.challenge ?? ''), now = ctx.now();
  if (!/^[\w-]{43}$/.test(challenge)) throw new Refused(400, 'invalid_challenge', 'Please update the app and try again.');
  const who = ctx.vault.lookup('phone', phone);
  // The try is counted first, so guesses sent at the same moment cannot share one.
  const entry = (await ctx.db.query('UPDATE sms_codes SET tries = tries + 1 WHERE phone_lookup = $1 AND expires_at > $2 RETURNING code_hash, tries', [who, now])).rows[0];
  if (!entry) throw new Refused(400, 'code_expired', 'This code has expired. Please request a new one.');
  if (entry.tries > MAX_TRIES) throw new Refused(429, 'too_many_attempts', 'Too many wrong codes. Please request a new one.');
  if (!timingSafeEqual(entry.code_hash, ctx.vault.code(phone, String(input.code ?? '')))) {
    throw new Refused(400, 'wrong_code', 'That code is not correct.', { triesLeft: MAX_TRIES - entry.tries });
  }
  const ticket = newToken();
  await inTransaction(ctx.db, async (tx) => {
    const used = await tx.query('DELETE FROM sms_codes WHERE phone_lookup = $1 AND code_hash = $2', [who, entry.code_hash]);
    if (!used.rowCount) throw new Refused(400, 'code_expired', 'This code has expired. Please request a new one.');
    await tx.query('INSERT INTO accounts (matrix_name, phone_lookup, phone_encrypted, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT (phone_lookup) DO NOTHING', [newMatrixName(), who, ctx.vault.encrypt(phone), now]);
    await tx.query('INSERT INTO login_tickets SELECT $1, id, $2, $3 FROM accounts WHERE phone_lookup = $4', [hashToken(ticket), challenge, later(ctx, TICKET_LASTS), who]);
  });
  return { ticket };
}

/** Called by the login server's sign-in step. A ticket works once, and only for the request it was made for. */
export async function redeemTicket(ctx: Context, ticket: string, challenge: string, client: string): Promise<string> {
  const t = (await ctx.db.query(`DELETE FROM login_tickets t USING accounts a WHERE t.ticket_hash = $1 AND a.id = t.account_id
    RETURNING t.challenge, t.expires_at, a.id, a.matrix_name`, [hashToken(ticket)])).rows[0];
  if (!t || t.expires_at <= ctx.now() || t.challenge !== challenge || client !== ctx.config.clients.android) {
    throw new Refused(400, 'ticket_invalid', 'This sign-in is no longer valid. Please request a new code.');
  }
  // Before the new phone can touch anything: set the old locked key copy aside, then sign the old phone out.
  await keepOldBackup(ctx, t.id, t.matrix_name);
  const phones = await ctx.login.sessions(t.matrix_name, client);
  for (const s of phones) await ctx.login.endSession(s.id);
  ctx.log('signed_in', { oldPhones: phones.length });
  return t.matrix_name;
}

/** The app calls this after signing in. It closes the browser session and settles two phones signing in together. */
export async function completeLogin(ctx: Context, authorization: string) {
  const me = await ctx.messages.whoami(authorization);
  if (!me) throw new Refused(401, 'not_signed_in', 'Please sign in again.');
  const phones = await ctx.login.sessions(me.name, ctx.config.clients.android);
  if (!phones.some((s) => s.device === me.device)) throw new Refused(403, 'phone_only', 'Please use your phone for this.');
  const isNew = await ctx.db.query('INSERT INTO sign_ins SELECT id, $2, $3 FROM accounts WHERE matrix_name = $1 ON CONFLICT DO NOTHING', [me.name, me.device, later(ctx, FRESH_LASTS)]);
  await ctx.login.endBrowserSessions(me.name);
  if (isNew.rowCount) for (const s of phones) if (s.device !== me.device) await ctx.login.endSession(s.id);
  return {};
}
