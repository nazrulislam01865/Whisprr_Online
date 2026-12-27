// Writes the settings and new secrets for one local system into .run/. Nothing in .run/ is ever committed.
// Addresses are the ones an app or browser sees. On a phone they reach this computer through the USB cable.
import { createPrivateKey, generateKeyPairSync, randomBytes } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const at = (p) => new URL(p, import.meta.url), secret = () => randomBytes(32).toString('hex');
const PUBLIC = { matrix: 'http://localhost:8009', login: 'http://localhost:8080', service: 'http://localhost:9000' };
const SERVER_NAME = 'whisprr.test';
// Fixed names of the apps, not secrets.
const CLIENT = { android: '01KDB0000000000000ANDR0D00', web: '01KDB00000000000000WEB0000', service: '01KDB0000000000000SERV1CE0', provider: '01KDB0000000000000PH0NE000' };
const pem = (type, options) => generateKeyPairSync(type, options).privateKey.export({ type: 'pkcs8', format: 'pem' });
const write = (name, v) => writeFileSync(at('.run/config/' + name), typeof v === 'string' ? v : JSON.stringify(v, null, 2), { mode: 0o644 });
mkdirSync(at('.run/config/'), { recursive: true });

const s = Object.fromEntries(['postgres', 'synapseDb', 'loginDb', 'serviceDb', 'shared', 'admin', 'provider', 'encryption', 'phone', 'cookie', 'macaroon', 'form'].map((k) => [k, secret()]));
const db = (user, password) => `postgresql://${user}:${password}@postgres:5432/${user}`;

// Each server has its own database and login, so one cannot read another's data.
write('postgres_password', s.postgres);
write('databases.sql', [['synapse', s.synapseDb], ['login', s.loginDb], ['whisprr', s.serviceDb]].map(([name, pw]) =>
  `CREATE ROLE ${name} LOGIN PASSWORD '${pw}';\nCREATE DATABASE ${name} OWNER ${name} TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C';\nREVOKE CONNECT ON DATABASE ${name} FROM PUBLIC;\n`).join(''));

// JSON is valid YAML, so both servers read these files directly.
write('signing.key', `ed25519 a_dev ${randomBytes(32).toString('base64').replace(/=+$/, '')}\n`);
write('log.yaml', { version: 1, formatters: { f: { format: '%(asctime)s %(levelname)s %(name)s %(message)s' } }, handlers: { c: { class: 'logging.StreamHandler', formatter: 'f' } }, root: { level: 'WARNING', handlers: ['c'] } });
write('homeserver.yaml', {
  server_name: SERVER_NAME, public_baseurl: PUBLIC.matrix + '/', pid_file: '/tmp/synapse.pid',
  listeners: [{ port: 8008, type: 'http', bind_addresses: ['0.0.0.0'], x_forwarded: true, resources: [{ names: ['client'] }] }],
  database: { name: 'psycopg2', args: { user: 'synapse', password: s.synapseDb, dbname: 'synapse', host: 'postgres' } },
  log_config: '/config/log.yaml', signing_key_path: '/config/signing.key', media_store_path: '/data/media',
  macaroon_secret_key: s.macaroon, form_secret: s.form, report_stats: false,
  // Closed to other servers (ADR-01). No presence, profiles search or registration of its own (ADR-05, ADR-06).
  trusted_key_servers: [], federation_domain_whitelist: [], enable_registration: false,
  presence: { enabled: false }, user_directory: { enabled: false },
  max_upload_size: '25M', redaction_retention_period: '1d',
  // Starting values from the prototypes (CR-17, CR-22). To be confirmed by the capacity test (PT-06).
  rc_message: { per_second: 5, burst_count: 100 }, rc_room_creation: { per_second: 1, burst_count: 50 },
  rc_invites: { per_room: { per_second: 50, burst_count: 300 }, per_issuer: { per_second: 50, burst_count: 300 } },
  rc_joins: { local: { per_second: 50, burst_count: 300 } }, rc_joins_per_room: { per_second: 50, burst_count: 300 },
  // QR linking, and the stand-by device, which can be switched off here (CR-27).
  experimental_features: { msc4108_enabled: true, msc3814_enabled: process.env.STANDBY !== '0' },
  matrix_authentication_service: { enabled: true, endpoint: 'http://login:8080/', secret: s.shared },
  // The rules for every chat (ADR-16). Synapse does not start without them.
  modules: [{ module: 'whisprr_policy.Policy', config: {} }],
});

const providerKey = createPrivateKey(pem('ec', { namedCurve: 'P-256' }));
write('login.yaml', {
  http: { public_base: PUBLIC.login + '/', trusted_proxies: ['172.16.0.0/12', '192.168.0.0/16', '10.0.0.0/8'], listeners: [
    { name: 'web', binds: [{ address: '0.0.0.0:8080' }], resources: [{ name: 'discovery' }, { name: 'human' }, { name: 'oauth' }, { name: 'compat' }, { name: 'graphql' }, { name: 'assets', path: '/mas/share/assets/' }] },
    // Not published by the gateway. Only the Whisprr service uses it.
    { name: 'admin', binds: [{ address: '0.0.0.0:8081' }], resources: [{ name: 'adminapi' }, { name: 'oauth' }, { name: 'health' }] }] },
  database: { uri: db('login', s.loginDb) },
  matrix: { kind: 'synapse', homeserver: SERVER_NAME, secret: s.shared, endpoint: 'http://synapse:8008/' },
  templates: { path: '/templates/', assets_manifest: '/mas/share/manifest.json', translations_path: '/mas/share/translations/' },
  secrets: { encryption: s.encryption, keys: [{ kid: 'login', key: pem('rsa', { modulusLength: 2048 }) }] },
  passwords: { enabled: false },
  oauth: { device_code_user_code_auto_fill_enabled: true },
  account: { email_change_allowed: false, displayname_change_allowed: false, password_registration_enabled: false, password_change_allowed: false, password_recovery_enabled: false, account_deactivation_allowed: false },
  policy: { wasm_module: '/mas/share/policy.wasm', data: { admin_clients: [CLIENT.service] } },
  clients: [
    { client_id: CLIENT.android, client_auth_method: 'none', client_name: 'Whisprr Online', redirect_uris: ['online.whisprr.app:/signed-in'] },
    { client_id: CLIENT.web, client_auth_method: 'none', client_name: 'Whisprr Online Web', redirect_uris: ['http://localhost:9999/callback'] },
    { client_id: CLIENT.service, client_auth_method: 'client_secret_basic', client_secret: s.admin }],
  upstream_oauth2: { providers: [{
    id: CLIENT.provider, human_name: 'Phone', issuer: PUBLIC.service, pkce_method: 'always',
    // Browsers use the public address, and the login server uses the inner one.
    discovery_mode: 'disabled', authorization_endpoint: PUBLIC.service + '/oidc/auth', token_endpoint: 'http://whisprr:9000/oidc/token', jwks_uri: 'http://whisprr:9000/oidc/jwks',
    client_id: 'login-server', client_secret: s.provider, token_endpoint_auth_method: 'client_secret_basic', id_token_signed_response_alg: 'ES256', scope: 'openid',
    additional_authorization_parameters: { prompt: 'login', wh_ticket: '{{ params.login_hint }}', wh_client: '{{ params.client_id }}', wh_challenge: '{{ params.code_challenge }}' },
    claims_imports: { skip_confirmation: true, localpart: { action: 'require', template: '{{ user.sub }}', on_conflict: 'fail' }, displayname: { action: 'force', template: 'Whisprr user' }, email: { action: 'ignore' } } }] },
});

write('whisprr.json', {
  publicUrl: PUBLIC.service, loginUrl: PUBLIC.login, loginAdminUrl: 'http://login:8081', matrixUrl: 'http://synapse:8008', serverName: SERVER_NAME,
  clients: { android: CLIENT.android, web: CLIENT.web }, loginAdmin: { id: CLIENT.service, secret: s.admin },
  provider: { callback: `${PUBLIC.login}/upstream/callback/${CLIENT.provider}`, secret: s.provider, cookieKey: s.cookie, jwk: { ...providerKey.export({ format: 'jwk' }), use: 'sig', alg: 'ES256', kid: 'identity' } },
  database: db('whisprr', s.serviceDb), phoneKey: s.phone, sms: { kind: 'file', path: '/sms/codes.txt', dailyLimit: 1000 },
});

// Login pages (ADR-14). The standard pages come with the login server; three are changed.
cpSync(at('.run/login/share/templates/'), at('.run/templates/'), { recursive: true });
const page = (name) => readFileSync(at('templates/' + name), 'utf8').replaceAll('@@ANDROID_CLIENT@@', CLIENT.android).replaceAll('@@SERVICE@@', PUBLIC.service);
writeFileSync(at('.run/templates/pages/consent.html'), page('consent.html'));
writeFileSync(at('.run/templates/pages/account/logged_out.html'), page('logged_out.html'));
const approval = at('.run/templates/pages/device_consent.html'), standard = readFileSync(approval, 'utf8'), mark = '{% elif grant.state == "rejected" %}';
if (standard.split(mark).length !== 2 || !standard.includes('id="confirm_device"') || !standard.includes('value="consent"')) throw new Error('The standard approval page has changed. Review templates/browser_approval.html before updating.');
writeFileSync(approval, standard.replace(mark, page('browser_approval.html') + mark));
