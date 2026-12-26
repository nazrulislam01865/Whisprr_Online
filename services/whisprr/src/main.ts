import { loadConfig } from './config.ts';
import type { Context } from './context.ts';
import { connect, migrate, removeExpired } from './db.ts';
import { loginServer } from './login-server.ts';
import { messageServer } from './message-server.ts';
import { PhoneVault } from './secrets.ts';
import { buildServer } from './server.ts';
import { fileSms } from './sms.ts';

const config = loadConfig();
const log: Context['log'] = (event, extra = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), event, ...extra }));
const ctx: Context = {
  config,
  db: connect(config.database, () => log('database_connection_lost')),
  login: loginServer(config.loginAdminUrl, config.loginAdmin),
  messages: messageServer(config.matrixUrl, config.serverName),
  sms: fileSms(config.sms.path),
  vault: new PhoneVault(config.phoneKey),
  now: () => new Date(),
  log,
};
await migrate(ctx.db);
const app = buildServer(ctx);
await app.listen({ host: '0.0.0.0', port: 9000 });
const cleaning = setInterval(() => removeExpired(ctx.db, ctx.now()).catch((e) => ctx.log('cleaning_failed', { reason: e.name })), 600_000);
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, async () => { clearInterval(cleaning); await app.close(); await ctx.db.end(); });
ctx.log('ready');
