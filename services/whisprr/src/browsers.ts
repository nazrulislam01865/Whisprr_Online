// Linked browsers (ADR-18, BR-06). The phone approves one exact code. Its ticket opens the login server's approval
// page without another SMS code, and is useless for any other code, account or browser.
import { later, type Context, type Phone } from './context.ts';
import { inTransaction } from './db.ts';
import { Refused } from './errors.ts';
import { hashToken, newToken } from './secrets.ts';

const MAX_BROWSERS = 4, TICKET_LASTS = 60_000;
export const APPROVAL_COOKIE = 'whisprr_link';
const plain = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function approveBrowser(ctx: Context, me: Phone, input: { uri?: unknown }) {
  const uri = URL.canParse(String(input.uri)) ? new URL(String(input.uri)) : null, code = plain(uri?.searchParams.get('code') ?? '');
  if (!uri || uri.origin !== new URL(ctx.config.loginUrl).origin || uri.pathname !== '/link' || !code) throw new Refused(400, 'invalid_address', 'This QR code is not from Whisprr Online.');
  const linked = (await ctx.login.sessions(me.name, ctx.config.clients.web)).length, ticket = newToken();
  await inTransaction(ctx.db, async (tx) => {
    await tx.query('SELECT 1 FROM accounts WHERE id = $1 FOR UPDATE', [me.accountId]);
    const waiting = (await tx.query("SELECT count(DISTINCT user_code)::int n FROM browser_approvals WHERE account_id = $1 AND user_code <> $2 AND expires_at > $3", [me.accountId, code, ctx.now()])).rows[0].n;
    if (linked + waiting >= MAX_BROWSERS) throw new Refused(409, 'too_many_browsers', 'You can link up to four browsers. Remove one first.');
    await tx.query("INSERT INTO browser_approvals VALUES ($1, $2, $3, 'ticket', $4)", [hashToken(ticket), me.accountId, code, later(ctx, TICKET_LASTS)]);
  });
  return { url: `${ctx.config.publicUrl}/link/open?ticket=${ticket}` };
}

/** Opened in the phone's browser. Swaps the ticket for a cookie, so the ticket cannot be used twice. */
export async function openApproval(ctx: Context, ticket: string) {
  const secret = newToken();
  const a = (await ctx.db.query("UPDATE browser_approvals SET secret_hash = $2, stage = 'open' WHERE secret_hash = $1 AND stage = 'ticket' AND expires_at > $3 RETURNING user_code", [hashToken(ticket), hashToken(secret), ctx.now()])).rows[0];
  if (!a) throw new Refused(400, 'ticket_invalid', 'This link has expired. Please scan the code again.');
  return { secret, location: `${ctx.config.loginUrl}/link?code=${a.user_code}` };
}

/** Sign-in step of the approval page. */
export async function approvalSignIn(ctx: Context, secret: string): Promise<string> {
  const a = (await ctx.db.query(`UPDATE browser_approvals b SET stage = 'signed_in' FROM accounts a
    WHERE b.secret_hash = $1 AND b.stage = 'open' AND b.expires_at > $2 AND a.id = b.account_id RETURNING a.matrix_name`, [hashToken(secret), ctx.now()])).rows[0];
  if (!a) throw new Refused(400, 'ticket_invalid', 'This link has expired. Please scan the code again.');
  return a.matrix_name;
}

/** The approval page asks whether the phone has just confirmed this exact code. */
export async function confirmApproval(ctx: Context, secret: string, code: string) {
  const r = await ctx.db.query("UPDATE browser_approvals SET stage = 'confirmed' WHERE secret_hash = $1 AND stage = 'signed_in' AND user_code = $2 AND expires_at > $3", [hashToken(secret), plain(code), ctx.now()]);
  if (!r.rowCount) throw new Refused(403, 'not_confirmed', 'Your phone has not confirmed this browser.');
  return {};
}

export async function finishApproval(ctx: Context, me: Phone) {
  await ctx.db.query("DELETE FROM browser_approvals WHERE account_id = $1 AND stage = 'confirmed'", [me.accountId]);
  await ctx.login.endBrowserSessions(me.name);
  return {};
}

export const listBrowsers = async (ctx: Context, me: Phone) =>
  ({ browsers: (await ctx.login.sessions(me.name, ctx.config.clients.web)).map(({ id, lastActive }) => ({ id, lastActive })) });

/** Removes one browser, or all of them. */
export async function removeBrowsers(ctx: Context, me: Phone, id?: string) {
  const chosen = (await ctx.login.sessions(me.name, ctx.config.clients.web)).filter((s) => !id || s.id === id);
  if (id && !chosen.length) throw new Refused(404, 'not_found', 'This browser is no longer linked.');
  for (const s of chosen) await ctx.login.endSession(s.id);
  return { removed: chosen.length };
}
