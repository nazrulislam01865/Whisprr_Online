// Minimal web client using the official Matrix web library. Driven by the tests through window.chat.
import * as sdk from 'matrix-js-sdk';
import { OnlySignedDevicesIsolationMode, decodeRecoveryKey } from 'matrix-js-sdk/lib/crypto-api';
import { encryptAttachment, decryptAttachment } from 'matrix-encrypt-attachment';

let client;
const seen = new Map(); // event ID -> { event, at }
const from64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const to64 = (b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
const body = (e) => (e.isDecryptionFailure() || e.getType() !== 'm.room.message' ? null : e.getContent().body);
const find = (text) => [...seen.values()].find((x) => body(x.event) === text);

window.chat = {
  async start({ server, user, device, token, recovery, history = 20 }) {
    const key = recovery && decodeRecoveryKey(recovery);
    client = sdk.createClient({ baseUrl: server, userId: user, deviceId: device, accessToken: token,
      cryptoCallbacks: { getSecretStorageKey: async ({ keys }) => (key ? [Object.keys(keys)[0], key] : null) } });
    await client.initRustCrypto({ cryptoDatabasePrefix: 'pt01-' + device });
    const crypto = client.getCrypto();
    crypto.setDeviceIsolationMode(new OnlySignedDevicesIsolationMode());
    client.on(sdk.RoomEvent.Timeline, (event) => { if (event.isEncrypted() && !seen.has(event.getId()) && event.getId().startsWith('$')) seen.set(event.getId(), { event, at: body(event) === null ? 0 : Date.now() }); });
    client.on(sdk.MatrixEventEvent.Decrypted, (event) => { const x = seen.get(event.getId()); if (x && !x.at && body(event) !== null) x.at = Date.now(); });
    await client.startClient({ initialSyncLimit: history });
    await new Promise((ok) => client.on(sdk.ClientEvent.Sync, (s) => s === 'PREPARED' && ok()));
    // Without the account's public keys the library cannot accept the private ones.
    await crypto.getUserDeviceInfo([user], true); await crypto.userHasCrossSigningKeys(user, true);
    if (!(await crypto.isCrossSigningReady())) await crypto.bootstrapCrossSigning({ authUploadDeviceSigningKeys: (upload) => upload(null) });
    return { signed: await crypto.isCrossSigningReady() };
  },
  stop() { client.stopClient(); },
  async create(opts) { return (await client.createRoom(opts)).room_id; },
  async join(room) { await client.joinRoom(room); },
  async invite(room, user) { await client.invite(room, user); },
  async remove(room, user) { await client.kick(room, user); },
  async send(room, text) { const t = Date.now(); const r = await client.sendTextMessage(room, text); return { event: r.event_id, ms: Date.now() - t }; },
  async sendFile(room, name, data) {
    const bytes = from64(data), { data: locked, info } = await encryptAttachment(bytes.buffer);
    const { content_uri } = await client.uploadContent(new Blob([locked]), { type: 'application/octet-stream', includeFilename: false });
    return (await client.sendMessage(room, { msgtype: 'm.image', body: name, file: { ...info, url: content_uri }, info: { mimetype: 'image/jpeg', size: bytes.length } })).event_id;
  },
  async getFile(name) {
    const file = find(name).event.getContent().file;
    const r = await fetch(client.mxcUrlToHttp(file.url, undefined, undefined, undefined, undefined, true, true), { headers: { Authorization: 'Bearer ' + client.getAccessToken() } });
    if (!r.ok) throw new Error('download ' + r.status);
    return to64(await decryptAttachment(await r.arrayBuffer(), file));
  },
  messages: (room) => [...seen.values()].filter((x) => x.event.getRoomId() === room).map((x) => ({ id: x.event.getId(), sender: x.event.getSender(), body: body(x.event) })),
  members: (room) => client.getRoom(room)?.getJoinedMemberCount(),
  async await(text, timeout = 20000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { const x = find(text); if (x) return { at: x.at }; await new Promise((r) => setTimeout(r, 50)); }
    return { missing: true };
  },
  async decrypt(raw) {
    const e = new sdk.MatrixEvent(raw);
    await client.decryptEventIfNeeded(e);
    return e.isDecryptionFailure() ? { error: e.decryptionFailureReason } : { body: e.getContent().body };
  },
  async signedBy(user, device) { return (await client.getCrypto().getDeviceVerificationStatus(user, device))?.signedByOwner; },
};
