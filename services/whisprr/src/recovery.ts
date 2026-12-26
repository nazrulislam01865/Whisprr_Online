// Locked copies of old key backups (ADR-19, CR-23 to CR-25). Everything kept here is encrypted by the user's own
// devices. Only the recovery key opens it, and this service never sees that key.
import { later, type Context, type Phone } from './context.ts';
import { Refused } from './errors.ts';

const KEEP_FOR = 30 * 86_400_000;
const matrixId = (ctx: Context, name: string) => `@${name}:${ctx.config.serverName}`;
const firstValue = (keys?: Record<string, string>) => Object.values(keys ?? {})[0];
const identityKey = (query: any, user: string) => firstValue(query?.master_keys?.[user]?.keys);

/** Sets the locked backup aside before a new phone is signed in, so that whoever holds that phone cannot destroy it. */
export async function keepOldBackup(ctx: Context, accountId: string, name: string): Promise<void> {
  const user = matrixId(ctx, name), data = `/_matrix/client/v3/user/${encodeURIComponent(user)}/account_data/`;
  await ctx.login.actAs(name, 'urn:matrix:client:api:*', async (token) => {
    const get = (path: string) => ctx.messages.request(token, 'GET', path);
    const version = await get('/_matrix/client/v3/room_keys/version'), keyId = (await get(data + 'm.secret_storage.default_key'))?.key;
    if (!version || !keyId) return; // recovery is off, so nobody could open the copy
    const same = await ctx.db.query('SELECT 1 FROM kept_backups WHERE account_id = $1 AND backup_version = $2 AND backup_etag = $3 AND key_id = $4 AND expires_at > $5', [accountId, version.version, version.etag, keyId, ctx.now()]);
    if (same.rowCount) return;
    const keyInfo = await get(data + 'm.secret_storage.key.' + encodeURIComponent(keyId)), secret = await get(data + 'm.megolm_backup.v1');
    const keys = await get('/_matrix/client/v3/room_keys/keys?version=' + encodeURIComponent(version.version));
    const identity = identityKey(await ctx.messages.request(token, 'POST', '/_matrix/client/v3/keys/query', { device_keys: { [user]: [] } }), user);
    if (!keyInfo || !secret || !identity) return;
    await ctx.db.query(`INSERT INTO kept_backups (account_id, backup_version, backup_etag, identity_key, key_id, key_info, locked_secret, locked_keys, expires_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (account_id, backup_version, backup_etag, key_id) DO UPDATE SET expires_at = excluded.expires_at`,
    [accountId, version.version, version.etag, identity, keyId, keyInfo, secret, keys?.rooms ?? {}, later(ctx, KEEP_FOR)]);
    ctx.log('old_backup_kept');
  });
}

/** Lets a phone that has just signed in by SMS replace the encryption identity, once. */
export async function startFresh(ctx: Context, me: Phone) {
  const allowed = await ctx.db.query('UPDATE sign_ins SET fresh_used = true WHERE account_id = $1 AND device = $2 AND NOT fresh_used AND fresh_until > $3', [me.accountId, me.device, ctx.now()]);
  if (!allowed.rowCount) throw new Refused(403, 'sign_in_again', 'Please sign in again with a new code first.');
  await ctx.login.actAs(me.name, 'urn:matrix:client:api:* urn:synapse:admin:*', (token) =>
    ctx.messages.request(token, 'POST', `/_synapse/admin/v1/users/${encodeURIComponent(matrixId(ctx, me.name))}/_allow_cross_signing_replacement_without_uia`, {}));
  // Browsers signed by the old identity can no longer be trusted by anyone.
  const browsers = await ctx.login.sessions(me.name, ctx.config.clients.web);
  for (const s of browsers) await ctx.login.endSession(s.id);
  ctx.log('started_fresh');
  return { browsersSignedOut: browsers.length };
}

/** After the recovery key is replaced or turned off, copies the old key could open must go too.
 *  Only a phone signed by the same identity may ask. Someone without the recovery key cannot be signed. */
export async function forgetOldBackups(ctx: Context, me: Phone) {
  const user = matrixId(ctx, me.name);
  const q = await ctx.messages.request(me.token, 'POST', '/_matrix/client/v3/keys/query', { device_keys: { [user]: [] } });
  const signer = Object.keys(q?.self_signing_keys?.[user]?.keys ?? {})[0];
  if (!signer || !q.device_keys?.[user]?.[me.device]?.signatures?.[user]?.[signer]) throw new Refused(403, 'not_confirmed', 'Enter your recovery key on this phone first.');
  const gone = await ctx.db.query('DELETE FROM kept_backups WHERE account_id = $1 AND identity_key = $2', [me.accountId, identityKey(q, user)]);
  return { removed: gone.rowCount };
}

export async function oldBackups(ctx: Context, me: Phone) {
  const { rows } = await ctx.db.query('SELECT key_id "keyId", key_info "keyInfo", locked_secret "lockedSecret", locked_keys "lockedKeys", expires_at "expiresAt" FROM kept_backups WHERE account_id = $1 AND expires_at > $2 ORDER BY expires_at DESC', [me.accountId, ctx.now()]);
  return { copies: rows };
}
