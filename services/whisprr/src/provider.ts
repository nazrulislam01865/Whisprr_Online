// Identity provider used only by the login server. It turns a one-time ticket into a sign-in.
import type { IncomingMessage, ServerResponse } from 'node:http';
import Provider from 'oidc-provider';
import { APPROVAL_COOKIE, approvalSignIn } from './browsers.ts';
import type { Context } from './context.ts';
import type { Db } from './db.ts';
import { redeemTicket } from './registration.ts';

/** Keeps the provider's working data in the database, so restarts and several copies of the service are safe. */
function storage(db: Db) {
  return class Storage {
    kind: string;
    constructor(kind: string) { this.kind = kind; }
    async upsert(id: string, payload: any, expiresIn?: number) {
      await db.query(`INSERT INTO oidc_state (kind, id, payload, grant_id, uid, expires_at) VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (kind, id) DO UPDATE SET payload = excluded.payload, grant_id = excluded.grant_id, uid = excluded.uid, expires_at = excluded.expires_at`,
      [this.kind, id, payload, payload.grantId ?? null, payload.uid ?? null, expiresIn ? new Date(Date.now() + expiresIn * 1000) : null]);
    }
    async #one(column: 'id' | 'uid', value: string) {
      const r = (await db.query(`SELECT payload, consumed_at FROM oidc_state WHERE kind = $1 AND ${column} = $2 AND (expires_at IS NULL OR expires_at > now())`, [this.kind, value])).rows[0];
      return r && { ...r.payload, ...(r.consumed_at ? { consumed: Math.floor(r.consumed_at.getTime() / 1000) } : {}) };
    }
    find(id: string) { return this.#one('id', id); }
    findByUid(uid: string) { return this.#one('uid', uid); }
    async findByUserCode() { return undefined; }
    async consume(id: string) { await db.query('UPDATE oidc_state SET consumed_at = now() WHERE kind = $1 AND id = $2', [this.kind, id]); }
    async destroy(id: string) { await db.query('DELETE FROM oidc_state WHERE kind = $1 AND id = $2', [this.kind, id]); }
    // Only this kind: a sign-in that is still waiting can carry the same grant, and must survive.
    async revokeByGrantId(id: string) { await db.query('DELETE FROM oidc_state WHERE kind = $1 AND grant_id = $2', [this.kind, id]); }
  };
}

export function identityProvider(ctx: Context) {
  const { config } = ctx, secure = config.publicUrl.startsWith('https:');
  const provider = new Provider(config.publicUrl, {
    adapter: storage(ctx.db) as any,
    clients: [{ client_id: 'login-server', client_secret: config.provider.secret, redirect_uris: [config.provider.callback], grant_types: ['authorization_code'], response_types: ['code'], token_endpoint_auth_method: 'client_secret_basic', id_token_signed_response_alg: 'ES256' }],
    jwks: { keys: [config.provider.jwk] } as any,
    cookies: { keys: [config.provider.cookieKey], long: { secure }, short: { secure } },
    extraParams: ['wh_ticket', 'wh_client', 'wh_challenge'],
    features: { devInteractions: { enabled: false } },
    routes: { authorization: '/oidc/auth', token: '/oidc/token', jwks: '/oidc/jwks', userinfo: '/oidc/userinfo', end_session: '/oidc/end', pushed_authorization_request: '/oidc/par' },
    interactions: { url: (_: unknown, i: { uid: string }) => '/oidc/interaction/' + i.uid },
    findAccount: (_: unknown, sub: string) => ({ accountId: sub, claims: () => ({ sub }) }),
    async loadExistingGrant(c: any) {
      const grant = new c.oidc.provider.Grant({ clientId: c.oidc.client.clientId, accountId: c.oidc.session.accountId });
      grant.addOIDCScope('openid');
      await grant.save();
      return grant;
    },
    renderError(c: any) { c.type = 'text'; c.body = 'This sign-in is no longer valid. Please go back to the app and try again.'; },
  } as any);
  provider.proxy = true;
  // Only the standard's short error code is logged. Descriptions could repeat what was sent.
  for (const kind of ['server_error', 'authorization.error', 'grant.error', 'jwks.error']) provider.on(kind, (_: unknown, e: any) => ctx.log('provider_error', { kind, reason: String(e.error ?? e.name) }));
  const handle = provider.callback();

  return {
    owns: (path: string) => path.startsWith('/oidc/') || path.startsWith('/.well-known/openid-configuration'),
    async handle(req: IncomingMessage, res: ServerResponse) {
      if (!req.url!.startsWith('/oidc/interaction/')) return handle(req, res);
      const { params } = await provider.interactionDetails(req, res);
      const text = (v: unknown) => (typeof v === 'string' ? v : '');
      // With a ticket, a phone is signing in. Without one, a phone is approving a browser.
      const accountId = params.wh_ticket
        ? await redeemTicket(ctx, text(params.wh_ticket), text(params.wh_challenge), text(params.wh_client))
        : await approvalSignIn(ctx, new RegExp(`(?:^|;\\s*)${APPROVAL_COOKIE}=([\\w-]+)`).exec(req.headers.cookie ?? '')?.[1] ?? '');
      await provider.interactionFinished(req, res, { login: { accountId, remember: false } }, { mergeWithLastSubmission: false });
    },
  };
}
