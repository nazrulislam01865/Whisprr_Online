// Test page for linking a browser to the phone. Development only: the real web app comes in Stage 4.
import * as sdk from 'matrix-js-sdk';
import { CryptoEvent, OnlySignedDevicesIsolationMode, VerificationRequestEvent, VerifierEvent } from 'matrix-js-sdk/lib/crypto-api';
import { signInByGeneratingQR } from 'matrix-js-sdk/lib/rendezvous';
import QRCode from 'qrcode';

const SERVER = 'http://localhost:8009', CLIENT = '01KDB00000000000000WEB0000', $ = (id) => document.getElementById(id);
const say = (t, step) => { $('status').textContent = t; window.step = step; };
let client, flow, current;

async function newCode() {
  const mine = current = new AbortController();
  for (const id of ['check', 'approve']) $(id).hidden = true;
  flow = await signInByGeneratingQR(sdk.createClient({ baseUrl: SERVER }), () => { if (mine === current && window.step === 'showing') newCode(); }, mine.signal);
  await QRCode.toCanvas($('code'), [{ data: flow.code, mode: 'byte' }], { errorCorrectionLevel: 'M', scale: 6 });
  window.qr = btoa(String.fromCharCode(...flow.code));
  $('code').hidden = false; say('Scan this code with the phone.', 'showing');
  flow.negotiateProtocols().then(() => {
    if (mine !== current) return;
    $('code').hidden = true; $('check').hidden = false; $('number').value = ''; $('number').focus();
    say('Type the number shown on the phone.', 'check');
  }, (e) => { if (mine === current) { if (window.step === 'showing') newCode(); else fail(e); } });
}
const fail = (e) => { say('Linking stopped: ' + (e.code ?? e.message ?? e) + '. Reload the page to try again.', 'failed'); };

$('check').onsubmit = async (event) => {
  event.preventDefault();
  if ($('number').value.trim() !== flow.checkCode) { flow.cancel('unknown'); fail(new Error('the number was not correct')); return; }
  try {
    $('check').hidden = true; say('Waiting for the phone.', 'waiting');
    const metadata = await sdk.createClient({ baseUrl: SERVER }).getAuthMetadata(), deviceId = 'WEB' + crypto.randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
    await flow.deviceAuthorizationGrant({ metadata, clientId: CLIENT, deviceId });
    const t = await flow.completeLoginOnNewDevice({ clientId: CLIENT });
    const me = await (await fetch(SERVER + '/_matrix/client/v3/account/whoami', { headers: { Authorization: 'Bearer ' + t.access_token } })).json();
    client = sdk.createClient({ baseUrl: SERVER, userId: me.user_id, deviceId: me.device_id, accessToken: t.access_token, refreshToken: t.refresh_token, oauth2ClientConfig: { clientId: CLIENT, deviceId: me.device_id } });
    // Kept in memory only: closing the page forgets everything.
    await client.initRustCrypto({ useIndexedDB: false });
    const c = client.getCrypto(); c.setDeviceIsolationMode(new OnlySignedDevicesIsolationMode());
    const { secrets } = await flow.shareSecrets();
    if (!secrets?.backup) throw new Error('the phone sent no backup key');
    await c.importSecretsBundle(secrets);
    client.on(sdk.HttpApiEvent.SessionLoggedOut, () => { client.stopClient(); $('messages').replaceChildren(); say('The phone removed this browser.', 'removed'); });
    client.on(CryptoEvent.VerificationRequestReceived, approve);
    client.on(sdk.RoomEvent.Timeline, show); client.on(sdk.MatrixEventEvent.Decrypted, show);
    await client.startClient({ initialSyncLimit: 1 });
    await new Promise((ok) => client.on(sdk.ClientEvent.Sync, (s) => s === 'PREPARED' && ok()));
    await c.crossSignDevice(me.device_id); await c.checkKeyBackupAndEnable();
    await flow.close?.();
    say('Linked. Loading messages.', 'loading');
    await c.restoreKeyBackup();
    for (const room of client.getRooms()) for (let from, page; !page || page.end; from = page.end) {
      page = await client.createMessagesRequest(room.roomId, from ?? null, 250, sdk.Direction.Backward);
      for (const e of page.chunk.map((x) => new sdk.MatrixEvent({ ...x, room_id: room.roomId }))) { await client.decryptEventIfNeeded(e); show(e); }
    }
    say(`Linked. ${rows.size} messages, ${[...rows.values()].filter((t) => t === null).length} of them unreadable.`, 'linked');
  } catch (e) { fail(e); }
};
const rows = new Map();
window.rows = () => [...rows.values()];
function show(e) {
  if (e.isBeingDecrypted?.() || !e.getId()?.startsWith('$') || (e.getType() !== 'm.room.message' && !e.isEncrypted())) return;
  const text = e.isDecryptionFailure() ? null : e.getContent().body ?? null, known = document.querySelector(`[data-id="${CSS.escape(e.getId())}"]`), li = known ?? document.createElement('li');
  rows.set(e.getId(), text); li.dataset.id = e.getId(); li.textContent = text ?? 'This message cannot be opened.';
  if (!known) $('messages').append(li);
}
// A new phone of the same person asks to be approved.
async function approve(r) {
  if (!r.isSelfVerification) return;
  let v;
  r.on(VerificationRequestEvent.Change, () => {
    if (!r.verifier || v) return;
    v = r.verifier;
    v.on(VerifierEvent.ShowSas, (s) => { $('numbers').textContent = window.numbers = s.sas.decimal ? s.sas.decimal.join(' ') : s.sas.emoji.map(([x]) => x).join(' '); $('approve').hidden = false; $('same').onclick = () => { $('approve').hidden = true; s.confirm(); }; });
    v.verify().then(() => say('The phone is approved.', 'approved'), fail);
  });
  await r.accept();
}
newCode().catch(fail);
