// Minimal web client: links by QR code, loads full history and keeps it in the browser.
// Driven by the tests through window.app. Throwaway test code.
import * as sdk from 'matrix-js-sdk';
import { CryptoEvent, OnlySignedDevicesIsolationMode, VerificationRequestEvent, VerifierEvent } from 'matrix-js-sdk/lib/crypto-api';
import { signInByGeneratingQR } from 'matrix-js-sdk/lib/rendezvous';
import QRCode from 'qrcode';
import jsQR from 'jsqr';

const to64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let client, session = JSON.parse(localStorage.getItem('session') ?? 'null');
const state = { step: 'new', error: null, codes: 0, history: null };

// ---- Local message store ----
let db;
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function openStore() {
  const r = indexedDB.open('messages', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('messages', { keyPath: 'id' }).createIndex('room', ['room', 'at']); r.result.createObjectStore('progress', { keyPath: 'room' }); };
  db = await req(r);
}
// Messages and the place reached are saved together, so an interruption can neither lose nor repeat any.
function save(rows, progress) {
  const t = db.transaction(['messages', 'progress'], 'readwrite');
  for (const m of rows) t.objectStore('messages').put(m);
  if (progress) t.objectStore('progress').put(progress);
  return new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
}
const row = (e) => ({ id: e.getId(), room: e.getRoomId(), sender: e.getSender(), at: e.getTs(), body: e.isDecryptionFailure() ? null : e.getContent().body ?? null });
const isMessage = (e) => e.getType() === 'm.room.message' || e.isEncrypted();

// ---- Linking ----
let flow, abort, startLink, answer;
async function newCode() {
  abort = new AbortController();
  const mine = abort, temp = sdk.createClient({ baseUrl: startLink.server });
  const f = await signInByGeneratingQR(temp, (reason) => { if (mine === abort && state.step === 'showing') { state.lastFailure = reason; newCode(); } }, mine.signal);
  // Draw the code and read it back, as a camera would.
  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, [{ data: f.code, mode: 'byte' }], { errorCorrectionLevel: 'M', scale: 6 });
  const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const read = jsQR(px.data, px.width, px.height)?.binaryData;
  flow = f; state.step = 'showing'; state.codes++; state.qr = read && to64(read); state.qrMatches = state.qr === to64(f.code);
  f.negotiateProtocols().then(() => { if (mine === abort) state.step = 'check'; }).catch((e) => { if (mine === abort && state.step !== 'showing') fail(e); else if (mine === abort) newCode(); });
}
const fail = (e) => { state.step = 'failed'; state.error = String(e.code ?? e.message ?? e); };
async function finishLink() {
  try {
    const device = 'WEB' + Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
    const metadata = await sdk.createClient({ baseUrl: startLink.server }).getAuthMetadata();
    await flow.deviceAuthorizationGrant({ metadata, clientId: startLink.clientId, deviceId: device });
    state.step = 'approving';
    const tokens = await flow.completeLoginOnNewDevice({ clientId: startLink.clientId });
    const me = await (await fetch(startLink.server + '/_matrix/client/v3/account/whoami', { headers: { Authorization: 'Bearer ' + tokens.access_token } })).json();
    session = { server: startLink.server, user: me.user_id, device: me.device_id, token: tokens.access_token, clientId: startLink.clientId };
    await open(async () => {
      const { secrets } = await flow.shareSecrets();
      if (!secrets?.backup) throw new Error('phone sent no backup key');
      await client.getCrypto().importSecretsBundle(secrets);
    });
    await flow.close?.();
    localStorage.setItem('session', JSON.stringify(session));
    state.step = 'linked';
  } catch (e) { fail(e); }
}

// ---- Running session ----
async function open(beforeStart) {
  await openStore();
  client = sdk.createClient({ baseUrl: session.server, userId: session.user, deviceId: session.device, accessToken: session.token });
  await client.initRustCrypto({ cryptoDatabasePrefix: 'pt02' });
  client.getCrypto().setDeviceIsolationMode(new OnlySignedDevicesIsolationMode());
  await beforeStart?.();
  const keep = (e) => { if (isMessage(e) && e.getId()?.startsWith('$') && !e.isBeingDecrypted()) { const m = row(e); if (m.body !== null) save([m]).catch(() => {}); } };
  client.on(sdk.RoomEvent.Timeline, keep); client.on(sdk.MatrixEventEvent.Decrypted, keep);
  client.on(sdk.RoomEvent.LocalEchoUpdated, keep);
  client.on(sdk.HttpApiEvent.SessionLoggedOut, () => wipe('removed'));
  // Another device of the same person asks to be approved. The person compares three numbers on both screens.
  client.on(CryptoEvent.VerificationRequestReceived, async (r) => {
    if (!r.isSelfVerification) return;
    state.approval = { from: r.otherDeviceId }; let v;
    r.on(VerificationRequestEvent.Change, () => {
      if (!r.verifier || v) return;
      v = r.verifier;
      v.on(VerifierEvent.ShowSas, (s) => { state.approval.numbers = s.sas.decimal; answer = (yes) => yes ? s.confirm() : s.mismatch(); });
      v.verify().then(() => { state.approval.done = true; }, (e) => { state.approval.error = String(e.message ?? e); });
    });
    await r.accept();
  });
  await client.startClient({ initialSyncLimit: 1 });
  await new Promise((ok) => client.on(sdk.ClientEvent.Sync, (s) => s === 'PREPARED' && ok()));
  if (beforeStart) await client.getCrypto().crossSignDevice(session.device);
  await client.getCrypto().checkKeyBackupAndEnable();
}
async function wipe(step) {
  client.stopClient(); state.stopHistory = true;
  db.close(); await wait(200);
  await client.clearStores({ cryptoDatabasePrefix: 'pt02' }).catch((e) => { state.wipeError = String(e); });
  await req(indexedDB.deleteDatabase('messages'));
  localStorage.clear(); session = null; state.step = step;
}

// ---- Full history, newest first ----
async function loadHistory({ batch = 500 } = {}) {
  const h = state.history = { started: Date.now(), rooms: 0, done: 0, saved: 0, unreadable: 0, bytes: 0, requests: 0, retries: 0, finished: false, ms: {} };
  const time = async (k, p) => { const t = performance.now(); try { return await p; } finally { h.ms[k] = Math.round((h.ms[k] ?? 0) + performance.now() - t); } };
  // Repeats a request until the connection returns.
  const steady = async (f) => { for (let n = 0; ; n++) { try { return await f(); } catch (e) { if (state.stopHistory || e.httpStatus === 401) throw e; h.retries++; await wait(Math.min(500 * 2 ** n, 5000)); } } };
  if (!localStorage.getItem('keys')) {
    const r = await time('keys', steady(() => client.getCrypto().restoreKeyBackup()));
    h.keys = r.imported; localStorage.setItem('keys', '1');
  }
  const rooms = (await steady(() => client.getJoinedRooms())).joined_rooms;
  const saved = new Map((await req(db.transaction('progress').objectStore('progress').getAll())).map((p) => [p.room, p]));
  h.rooms = rooms.length; h.resumedFrom = [...saved.values()].filter((p) => p.next || p.done).length;
  let queue = rooms.map((room) => saved.get(room) ?? { room, next: null, done: false }).filter((p) => !p.done);
  h.done = rooms.length - queue.length;
  while (queue.length) {
    // Every chat gets its newest messages before any chat gets older ones.
    const round = queue; queue = [];
    const worker = async () => {
      for (let p; (p = round.shift());) {
        const q = `?dir=b&limit=${batch}` + (p.next ? '&from=' + encodeURIComponent(p.next) : '');
        const text = await time('download', steady(async () => {
          const r = await fetch(`${session.server}/_matrix/client/v3/rooms/${encodeURIComponent(p.room)}/messages${q}`, { headers: { Authorization: 'Bearer ' + session.token } });
          if (!r.ok) throw Object.assign(new Error('http ' + r.status), { httpStatus: r.status });
          return r.text();
        }));
        h.requests++; h.bytes += text.length;
        const page = JSON.parse(text), events = page.chunk.filter((e) => e.type === 'm.room.encrypted' || e.type === 'm.room.message').map((e) => new sdk.MatrixEvent(e));
        await time('decrypt', Promise.all(events.map((e) => client.decryptEventIfNeeded(e))));
        const rows = events.map(row);
        p = { room: p.room, next: page.end ?? null, done: !page.end || !page.chunk.length };
        await time('save', save(rows, p));
        h.saved += rows.length; h.unreadable += rows.filter((m) => m.body === null).length;
        if (p.done) h.done++; else queue.push(p);
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
  }
  h.finished = true; h.total = Date.now() - h.started;
  return h;
}

window.app = {
  state: () => state,
  async link(options) { startLink = options; await newCode(); },
  checkCode: () => flow.checkCode,
  // The person types the number shown on the phone.
  enterCheck(code) { if (code !== flow.checkCode) { flow.cancel('unknown'); fail('wrong check code'); return false; } finishLink(); return true; },
  async resume() { await open(); state.step = 'linked'; },
  signed: async () => ({ ready: await client.getCrypto().isCrossSigningReady(), self: (await client.getCrypto().getDeviceVerificationStatus(session.user, session.device))?.signedByOwner, user: session.user, device: session.device, token: session.token, backup: await client.getCrypto().getActiveSessionBackupVersion() }),
  answer: async (yes) => { await answer(yes); },
  secrets: () => client.getCrypto().exportSecretsBundle(),
  startHistory(o) { state.historyRun = loadHistory(o).catch((e) => { state.history.error = String(e.message ?? e); }); },
  send: async (room, text) => (await client.sendTextMessage(room, text)).event_id,
  count: () => req(db.transaction('messages').objectStore('messages').count()),
  all: () => req(db.transaction('messages').objectStore('messages').getAll()),
  has: async (text) => (await req(db.transaction('messages').objectStore('messages').getAll())).some((m) => m.body === text),
  // Simplest possible search: read everything once, then look through it.
  async search(word) {
    const t = performance.now(), l = (await req(db.transaction('messages').objectStore('messages').getAll())).map((m) => [m.id, m.body?.toLowerCase()]);
    const read = performance.now() - t, t2 = performance.now(), found = l.filter(([, b]) => b?.includes(word.toLowerCase())).length;
    return { found, 'read ms': Math.round(read), 'search ms': Math.round(performance.now() - t2) };
  },
  storage: async () => (await navigator.storage.estimate()).usage,
  async logout() { // the session belongs to the login server, so it is ended there
    const { revocation_endpoint } = await client.getAuthMetadata();
    const r = await fetch(revocation_endpoint, { method: 'POST', body: new URLSearchParams({ token: session.token, client_id: session.clientId }) });
    if (!r.ok) throw new Error('logout ' + r.status);
    await wipe('logged out');
  },
  leftovers: async () => ({ databases: (await indexedDB.databases()).map((d) => d.name), local: Object.keys(localStorage) }),
};
