// Generates secrets and server settings for one run. Nothing here is reused.
import { randomBytes, generateKeyPairSync } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const dir = '.run/config/';
mkdirSync(dir, { recursive: true });
const s = () => randomBytes(32).toString('hex');
const ids = {
  android: '01KDB0000000000000ANDR0D00', web: '01KDB00000000000000WEB0000',
  admin: '01KDB000000000000ADM1N0000', provider: '01KDB0000000000000PH0NE000',
};
const s0 = s(), pg = s(), shared = s(), adminSecret = s(), upstreamSecret = s();
const pem = () => generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
const write = (f, v) => writeFileSync(dir + f, typeof v === 'string' ? v : JSON.stringify(v, null, 2));
write('postgres_password', pg);
write('signing.key', `ed25519 a_test ${randomBytes(32).toString('base64').replace(/=+$/, '')}\n`);
write('log.yaml', { version: 1, formatters: { f: { format: '%(asctime)s %(levelname)s %(name)s %(message)s' } },
  handlers: { c: { class: 'logging.StreamHandler', formatter: 'f' } }, root: { level: 'INFO', handlers: ['c'] } });
// JSON is valid YAML, so both servers read these files directly.
write('homeserver.yaml', {
  server_name: 'whisprr.test', public_baseurl: 'http://localhost:8008/', pid_file: '/tmp/synapse.pid',
  listeners: [{ port: 8008, type: 'http', bind_addresses: ['127.0.0.1'], resources: [{ names: ['client'] }] }],
  database: { name: 'psycopg2', args: { user: 'postgres', password: pg, dbname: 'synapse', host: '127.0.0.1', port: 55432 } },
  log_config: '/run-config/log.yaml', signing_key_path: '/run-config/signing.key', media_store_path: '/tmp/media',
  macaroon_secret_key: s(), form_secret: s(), report_stats: false, trusted_key_servers: [],
  federation_domain_whitelist: [], enable_registration: false,
  // The normal limit of 10 quick messages, then one every 5 seconds, is too low for chat.
  rc_message: process.env.FAST_SEND ? { per_second: 5000, burst_count: 5000 } : { per_second: 5, burst_count: 100 },
  // QR sign-in is still experimental in Synapse. The web library supports only this older version.
  // STANDBY=1 also allows a locked stand-by device, which collects message keys while no phone works.
  experimental_features: { msc4108_enabled: true, msc3814_enabled: !!process.env.STANDBY },
  // Synapse normally allows about 10 invitations at once, then one every 3 seconds. A 256-member group needs more.
  // The default allows only about 10 new chats at once for each person.
  rc_room_creation: { per_second: 1, burst_count: 50 },
  rc_invites: { per_room: { per_second: 50, burst_count: 300 }, per_issuer: { per_second: 50, burst_count: 300 } },
  rc_joins: { local: { per_second: 50, burst_count: 300 } }, rc_joins_per_room: { per_second: 50, burst_count: 300 }, presence: { enabled: false }, user_directory: { enabled: false },
  matrix_authentication_service: { enabled: true, endpoint: 'http://localhost:8080/', secret: shared },
});
const key = pem().export({ type: 'pkcs8', format: 'pem' });
const mas = (templates) => ({
  http: { public_base: 'http://localhost:8080/', listeners: [
    { name: 'web', binds: [{ address: '127.0.0.1:8082' }],
      resources: [{ name: 'discovery' }, { name: 'human' }, { name: 'oauth' }, { name: 'compat' }, { name: 'graphql' }, { name: 'assets', path: '/mas/share/assets/' }] },
    { name: 'internal', binds: [{ address: '127.0.0.1:8081' }], resources: [{ name: 'adminapi' }, { name: 'oauth' }, { name: 'health' }] }] },
  database: { uri: `postgresql://postgres:${pg}@127.0.0.1:55432/mas` },
  matrix: { kind: 'synapse', homeserver: 'whisprr.test', secret: shared, endpoint: 'http://localhost:8008/' },
  templates: { path: templates, assets_manifest: '/mas/share/manifest.json', translations_path: '/mas/share/translations/' },
  secrets: { encryption: s0, keys: [{ kid: 'test', key }] },
  passwords: { enabled: false },
  oauth: { device_code_user_code_auto_fill_enabled: true },
  experimental: { access_token_ttl: 3600 }, // long enough for the group test
  account: { email_change_allowed: false, displayname_change_allowed: false, password_registration_enabled: false,
    password_change_allowed: false, password_recovery_enabled: false, account_deactivation_allowed: false },
  policy: { wasm_module: '/mas/share/policy.wasm', data: { admin_clients: [ids.admin] } },
  clients: [
    { client_id: ids.android, client_auth_method: 'none', client_name: 'Whisprr Online', redirect_uris: ['online.whisprr.test:/callback'] },
    { client_id: ids.web, client_auth_method: 'none', client_name: 'Whisprr Online Web', redirect_uris: ['http://localhost:9999/callback'] },
    { client_id: ids.admin, client_auth_method: 'client_secret_basic', client_secret: adminSecret }],
  upstream_oauth2: { providers: [{
    id: ids.provider, human_name: 'Phone', issuer: 'http://localhost:9000', discovery_mode: 'insecure', pkce_method: 'always',
    client_id: 'mas', client_secret: upstreamSecret, token_endpoint_auth_method: 'client_secret_basic', scope: 'openid',
    additional_authorization_parameters: { prompt: 'login', wh_ticket: '{{ params.login_hint }}',
      wh_client: '{{ params.client_id }}', wh_challenge: '{{ params.code_challenge }}' },
    claims_imports: { skip_confirmation: true, localpart: { action: 'require', template: '{{ user.sub }}', on_conflict: 'fail' },
      displayname: { action: 'force', template: 'Whisprr user' }, email: { action: 'ignore' } } }] },
});

write('mas-standard.yaml', mas('/mas/share/templates/'));
write('mas-auto.yaml', mas('/templates/'));
write('identity.json', { ids, adminSecret, upstreamSecret, phoneKey: s(), cookieKey: s(), jwk: pem().export({ format: 'jwk' }) });
const t = readFileSync('config/templates/consent.html', 'utf8').replaceAll('@@ANDROID_CLIENT@@', ids.android);
writeFileSync('.run/templates/pages/consent.html', t);
writeFileSync('.run/templates/pages/account/logged_out.html', readFileSync('config/templates/logged_out.html'));
// Browser linking: the standard approval page stays, with its warning, but approves by itself when the
// Whisprr service confirms that the phone has just approved this exact code.
const page = '.run/templates/pages/device_consent.html', original = readFileSync(page, 'utf8'), mark = '{% elif grant.state == "rejected" %}';
if (original.split(mark).length !== 2 || !original.includes('id="confirm_device"') || !original.includes('value="consent"')) throw new Error('the standard approval page has changed; review it');
writeFileSync(page, original.replace(mark, readFileSync('config/templates/device_confirm.html', 'utf8') + mark));
