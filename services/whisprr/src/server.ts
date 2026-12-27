import { createServer, type Server } from 'node:http';
import Fastify, { type FastifyRequest } from 'fastify';
import { APPROVAL_COOKIE, approveBrowser, confirmApproval, finishApproval, listBrowsers, openApproval, removeBrowsers } from './browsers.ts';
import { requirePhone, type Context } from './context.ts';
import { checkUsername, editProfile, MAX_PHOTO_BYTES, ownPhoto, ownProfile, removePhoto, setPhoto } from './directory.ts';
import { Refused } from './errors.ts';
import { findPerson, peopleIn, photoIn } from './people.ts';
import { identityProvider } from './provider.ts';
import { forgetOldBackups, oldBackups, startFresh } from './recovery.ts';
import { completeLogin, requestCode, verifyCode } from './registration.ts';

export function buildServer(ctx: Context) {
  const provider = identityProvider(ctx), secure = ctx.config.publicUrl.startsWith('https:');
  const answer = (e: any, id: string) => {
    if (e instanceof Refused) return { status: e.status, body: { error: { code: e.code, message: e.message, requestId: id, ...e.extra } } };
    if (e.statusCode >= 400 && e.statusCode < 500) return { status: e.statusCode as number, body: { error: { code: 'bad_request', message: 'The request was not understood.', requestId: id } } };
    ctx.log('internal_error', { requestId: id, reason: String(e?.name), at: String(e?.stack ?? '').split('\n')[1]?.trim() ?? '' });
    return { status: 500, body: { error: { code: 'internal', message: 'Something went wrong. Please try again.', requestId: id } } };
  };
  const app = Fastify<Server>({
    logger: false, // requests contain phone numbers and codes, so only chosen events are logged
    trustProxy: (_, hop) => hop < 1, // only the gateway in front
    bodyLimit: 10_000,
    genReqId: () => crypto.randomUUID(),
    serverFactory: (handler) => createServer((req, res) => {
      if (!provider.owns(req.url!)) return handler(req, res);
      provider.handle(req, res).catch((e) => {
        const { status, body } = answer(e, crypto.randomUUID());
        if (!res.headersSent) res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
        res.end(body.error.message + '\n');
      });
    }),
  });
  app.addContentTypeParser('image/jpeg', { parseAs: 'buffer' }, (_, photo, done) => done(null, photo));
  app.addHook('onSend', async (_, reply) => { reply.header('cache-control', 'no-store').header('referrer-policy', 'no-referrer').header('x-content-type-options', 'nosniff'); });
  app.setErrorHandler((e, req, reply) => { const a = answer(e, req.id); return reply.code(a.status).send(a.body); });
  app.setNotFoundHandler((req, reply) => reply.code(404).send({ error: { code: 'not_found', message: 'Not found.', requestId: req.id } }));

  const phone = (req: FastifyRequest) => requirePhone(ctx, req.headers.authorization ?? '');
  const body = (req: FastifyRequest) => (req.body ?? {}) as Record<string, unknown>;
  const query = (req: FastifyRequest, name: string) => String((req.query as Record<string, unknown>)[name] ?? '');
  const cookie = (req: FastifyRequest) => new RegExp(`(?:^|;\\s*)${APPROVAL_COOKIE}=([\\w-]+)`).exec(req.headers.cookie ?? '')?.[1] ?? '';

  app.get('/health', async () => { await ctx.db.query('SELECT 1'); return { ok: true }; });

  app.post('/v1/registration/code', (req) => requestCode(ctx, body(req), req.ip));
  app.post('/v1/registration/verify', (req) => verifyCode(ctx, body(req)));
  app.post('/v1/registration/complete', (req) => completeLogin(ctx, req.headers.authorization ?? ''));

  app.get('/v1/profile', async (req) => ownProfile(ctx, await phone(req)));
  app.patch('/v1/profile', async (req) => editProfile(ctx, await phone(req), body(req)));
  app.get('/v1/profile/photo', async (req, reply) => reply.type('image/jpeg').send(await ownPhoto(ctx, await phone(req))));
  app.put('/v1/profile/photo', { bodyLimit: MAX_PHOTO_BYTES }, async (req) => setPhoto(ctx, await phone(req), req.body));
  app.delete('/v1/profile/photo', async (req) => removePhoto(ctx, await phone(req)));
  app.get<{ Params: { name: string } }>('/v1/usernames/:name', async (req) => checkUsername(ctx, await phone(req), req.params.name));

  app.get<{ Params: { username: string } }>('/v1/people/:username', async (req) => findPerson(ctx, await phone(req), req.params.username));
  app.post('/v1/chats/people', async (req) => peopleIn(ctx, await phone(req), body(req)));
  app.get<{ Params: { chat: string } }>('/v1/chats/:chat/photo', async (req, reply) => reply.type('image/jpeg').send(await photoIn(ctx, await phone(req), req.params.chat)));

  app.post('/v1/devices/approvals', async (req) => approveBrowser(ctx, await phone(req), body(req)));
  app.post('/v1/devices/approvals/complete', async (req) => finishApproval(ctx, await phone(req)));
  app.get('/v1/devices', async (req) => listBrowsers(ctx, await phone(req)));
  app.delete('/v1/devices', async (req) => removeBrowsers(ctx, await phone(req)));
  app.delete<{ Params: { id: string } }>('/v1/devices/:id', async (req) => removeBrowsers(ctx, await phone(req), req.params.id));
  app.get('/link/open', async (req, reply) => {
    const { secret, location } = await openApproval(ctx, query(req, 'ticket'));
    return reply.header('set-cookie', `${APPROVAL_COOKIE}=${secret}; HttpOnly; SameSite=Lax; Path=/; Max-Age=60${secure ? '; Secure' : ''}`).redirect(location, 303);
  });
  app.get('/link/confirmed', async (req, reply) => {
    reply.header('access-control-allow-origin', new URL(ctx.config.loginUrl).origin).header('access-control-allow-credentials', 'true');
    return confirmApproval(ctx, cookie(req), query(req, 'code'));
  });

  app.post('/v1/recovery/start-fresh', async (req) => startFresh(ctx, await phone(req)));
  app.post('/v1/recovery/key-changed', async (req) => forgetOldBackups(ctx, await phone(req)));
  app.get('/v1/recovery/old', async (req) => oldBackups(ctx, await phone(req)));
  return app;
}
