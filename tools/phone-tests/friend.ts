// A contact for the phone tests: another person, signed in from this computer.
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as sdk from 'matrix-js-sdk';
import { OnlySignedDevicesIsolationMode } from 'matrix-js-sdk/lib/crypto-api/index.js';
import { logger } from 'matrix-js-sdk/lib/logger.js';

const SERVICE = 'http://localhost:9000', LOGIN = 'http://localhost:8080', MATRIX = 'http://localhost:8009', CLIENT = '01KDB0000000000000ANDR0D00', RETURN = 'online.whisprr.app:/signed-in';
const codes = new URL('../../services/matrix/.run/sms/codes.txt', import.meta.url);
(logger as any).setLevel('silent');

export const newPhone = () => '+88017' + String(randomInt(1e8)).padStart(8, '0');
export const lastCode = (phone: string) => readFileSync(codes, 'utf8').trim().split('\n').findLast((l) => l.startsWith(phone + ' '))?.split(' ')[1];
async function service(path: string, body: unknown, token?: string, method = 'POST') {
  const r = await fetch(SERVICE + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
  const json = (await r.json()) as any;
  if (!r.ok) throw new Error(`${path}: ${json.error?.code}`);
  return json;
}

/** Follows the sign-in pages as a browser would. The only form on the way is our own "continue by itself" page. */
async function follow(address: string): Promise<string> {
  const cookies = new Map<string, string>();
  const go = async (url: string, body?: URLSearchParams) => {
    const host = new URL(url).host, jar = [...cookies].filter(([k]) => k.startsWith(host + ' ')).map(([k, v]) => `${k.split(' ')[1]}=${v}`).join('; ');
    const r = await fetch(url, { redirect: 'manual', method: body ? 'POST' : 'GET', body, headers: { cookie: jar, ...(body ? { origin: new URL(url).origin } : {}) } });
    for (const c of r.headers.getSetCookie()) { const [, k, v] = c.match(/^([^=]+)=([^;]*)/)!; cookies.set(`${host} ${k}`, v!); }
    return r;
  };
  let url = address, r = await go(url);
  for (let i = 0; i < 20; i++) {
    const to = r.headers.get('location');
    if (to?.startsWith(RETURN)) return new URL(to).searchParams.get('code')!;
    if (to) { url = new URL(to, url).href; r = await go(url); continue; }
    const csrf = (await r.text()).match(/id="continue"[^]*?name="csrf" value="([^"]+)"/)?.[1];
    if (!csrf) break;
    r = await go(url, new URLSearchParams({ csrf }));
  }
  throw new Error('sign-in stopped at ' + new URL(url).pathname);
}

const DELIVERED = 'online.whisprr.delivered.v1';

export class Friend {
  readonly seen: { room: string; text: string | null; at: number; photo?: boolean }[] = [];
  readonly changedIdentity: string[] = [];
  /** For each chat, up to when the other person says that messages have arrived. */
  readonly arrived: Record<string, number> = {};
  user = '';
  username = '';
  /** Accepts every request at once, unless a test wants to look first. */
  private accepting = true;
  private client!: sdk.MatrixClient;
  private token = '';

  static async create({ name = 'Contact', accepting = true } = {}) {
    const f = new Friend(), phone = newPhone(), verifier = randomBytes(32).toString('base64url'), challenge = createHash('sha256').update(verifier).digest('base64url'), device = 'FRIEND' + randomBytes(5).toString('hex').toUpperCase();
    await service('/v1/registration/code', { phone });
    const { ticket } = await service('/v1/registration/verify', { phone, code: lastCode(phone), challenge });
    const code = await follow(`${LOGIN}/authorize?` + new URLSearchParams({ response_type: 'code', client_id: CLIENT, redirect_uri: RETURN, scope: `openid urn:matrix:client:api:* urn:matrix:client:device:${device}`, state: 'x', code_challenge: challenge, code_challenge_method: 'S256', login_hint: ticket }));
    const t = (await (await fetch(LOGIN + '/oauth2/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: RETURN, client_id: CLIENT, code_verifier: verifier }) })).json()) as any;
    f.token = t.access_token;
    await service('/v1/registration/complete', {}, f.token);
    f.accepting = accepting; f.username = 'c' + randomBytes(6).toString('hex');
    await service('/v1/profile', { name, username: f.username }, f.token, 'PATCH');
    const me = (await (await fetch(MATRIX + '/_matrix/client/v3/account/whoami', { headers: { authorization: 'Bearer ' + f.token } })).json()) as any;
    f.user = me.user_id;
    f.client = sdk.createClient({ baseUrl: MATRIX, userId: me.user_id, deviceId: me.device_id, accessToken: f.token, refreshToken: t.refresh_token, oauthClientId: CLIENT });
    await f.client.initRustCrypto({ useIndexedDB: false });
    const crypto = f.client.getCrypto()!;
    crypto.setDeviceIsolationMode(new OnlySignedDevicesIsolationMode());
    await crypto.bootstrapCrossSigning({ authUploadDeviceSigningKeys: async (send) => { await send(null); } });
    f.client.on(sdk.RoomMemberEvent.Membership, (_, m) => { if (f.accepting && m.userId === f.user && m.membership === 'invite') void f.client.joinRoom(m.roomId); });
    f.client.on(sdk.ClientEvent.ReceivedToDeviceMessage, ({ message, encryptionInfo }) => {
      if (message.type === DELIVERED && encryptionInfo) Object.assign(f.arrived, (message.content as any).upTo);
    });
    const keep = (e: sdk.MatrixEvent) => {
      if (e.getSender() === f.user || !e.getId()?.startsWith('$') || e.isBeingDecrypted() || (e.getType() !== 'm.room.message' && !e.isEncrypted())) return;
      const old = f.seen.find((s) => (s as any).id === e.getId()), row = { id: e.getId(), room: e.getRoomId()!, at: old?.at ?? Date.now(), text: e.isDecryptionFailure() ? null : (e.getContent().body ?? null), photo: e.getContent().msgtype === 'm.image' };
      if (old) Object.assign(old, row); else f.seen.push(row);
    };
    f.client.on(sdk.RoomEvent.Timeline, (e) => keep(e));
    f.client.on(sdk.MatrixEventEvent.Decrypted, (e) => keep(e));
    await f.client.startClient({ initialSyncLimit: 50 });
    await new Promise<void>((ok) => f.client.on(sdk.ClientEvent.Sync, (s) => { if (s === 'PREPARED') ok(); }));
    return f;
  }
  /** Waits until this contact has joined the chat that the phone started. */
  async joined(room: string) {
    for (let i = 0; i < 100 && this.client.getRoom(room)?.getMyMembership() !== 'join'; i++) await new Promise((r) => setTimeout(r, 100));
  }
  async send(room: string, texts: string[]) {
    await this.joined(room);
    for (const t of texts) await this.client.sendTextMessage(room, t);
  }
  /** Asks somebody to chat, as the app does (CR-28). */
  async ask(user: string, text: string) {
    const { room_id } = await this.client.createRoom({ preset: sdk.Preset.TrustedPrivateChat, is_direct: true, invite: [user], initial_state: [
      { type: 'm.room.encryption', state_key: '', content: { algorithm: 'm.megolm.v1.aes-sha2' } }, { type: 'm.room.history_visibility', state_key: '', content: { history_visibility: 'invited' } }] });
    // The invitation must have come back from the server first. Otherwise the message is not encrypted for the new person.
    while (this.client.getRoom(room_id)?.getMember(user)?.membership !== 'invite') await new Promise((r) => setTimeout(r, 100));
    await this.send(room_id, [text]);
    return room_id;
  }
  requests() { return this.client.getRooms().filter((r) => r.getMyMembership() === 'invite').map((r) => r.roomId); }
  other(room: string) { return this.client.getRoom(room)!.getJoinedMembers().find((m) => m.userId !== this.user)!.userId; }
  async join(room: string) { await this.client.joinRoom(room); await this.joined(room); await this.client.scrollback(this.client.getRoom(room)!, 30); }
  private last(room: string) { return this.client.getRoom(room)!.getLiveTimeline().getEvents().findLast((e) => e.getSender() !== this.user && (e.isEncrypted() || e.getType() === 'm.room.message'))!; }
  /** Tells the sender that their messages have arrived, or have been read. */
  async tell(room: string, what: 'delivered' | 'read') {
    const e = this.last(room), from = e.getSender()!, crypto = this.client.getCrypto()!;
    if (what === 'read') { await this.client.sendReadReceipt(e); return; }
    const devices = [...(await crypto.getUserDeviceInfo([from], true)).get(from)!.keys()].map((deviceId) => ({ userId: from, deviceId }));
    await this.client.queueToDevice(await crypto.encryptToDeviceMessages(DELIVERED, devices, { v: 1, upTo: { [room]: e.getTs() } }));
  }
  /** The latest of this contact's own messages that the other person has read. */
  hasRead(room: string, by: string) {
    const r = this.client.getRoom(room)!, id = r.getEventReadUpTo(by), all = r.getLiveTimeline().getEvents(), at = all.findIndex((e) => e.getId() === id);
    return all.slice(0, at + 1).findLast((e) => e.getSender() === this.user && e.isEncrypted())?.getContent().body ?? null;
  }
  /** Accepts that the other person's identity has changed, as somebody would after a warning. */
  async accept(user: string) { await this.client.getCrypto()!.pinCurrentUserIdentity(user); }
  async status(user: string) { const s = await this.client.getCrypto()!.getUserVerificationStatus(user); return { needsApproval: s.needsUserApproval }; }
  stop() { this.client.stopClient(); }
}
