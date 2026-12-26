import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { Refused } from './errors.ts';
import type { LoginServer } from './login-server.ts';
import type { MessageServer } from './message-server.ts';
import type { PhoneVault } from './secrets.ts';
import type { SmsSender } from './sms.ts';

/** Everything the modules share. Tests replace parts of it. */
export type Context = {
  config: Config;
  db: Db;
  login: LoginServer;
  messages: MessageServer;
  sms: SmsSender;
  vault: PhoneVault;
  now: () => Date;
  /** Events only. Never a number, code, name or message (BR-28). */
  log: (event: string, extra?: Record<string, string | number>) => void;
};
export type Phone = { accountId: string; name: string; device: string; token: string };

export const later = (ctx: Context, ms: number) => new Date(ctx.now().getTime() + ms);

/** Accepts only the account's phone. A linked browser is refused. */
export async function requirePhone(ctx: Context, authorization: string): Promise<Phone> {
  const me = await ctx.messages.whoami(authorization);
  if (!me) throw new Refused(401, 'not_signed_in', 'Please sign in again.');
  const phones = await ctx.login.sessions(me.name, ctx.config.clients.android);
  if (!phones.some((s) => s.device === me.device)) throw new Refused(403, 'phone_only', 'Please use your phone for this.');
  const { rows } = await ctx.db.query('SELECT id FROM accounts WHERE matrix_name = $1', [me.name]);
  if (!rows[0]) throw new Refused(401, 'not_signed_in', 'Please sign in again.');
  return { accountId: rows[0].id, name: me.name, device: me.device, token: authorization.slice(7) };
}
