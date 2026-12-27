// Names, usernames, bios and photos (BR-03 to BR-05).
import { randomUUID } from 'node:crypto';
import type { Context, Phone } from './context.ts';
import { inTransaction, type Queryable } from './db.ts';
import { Refused } from './errors.ts';

const DAY = 86_400_000, CHANGE_AFTER = 14 * DAY;
export const NAME_HELD = 30 * DAY;
const CHECKS_PER_HOUR = 200, CHANGES_PER_HOUR = 60;
const MAX_NAME = 50, MAX_BIO = 160, MAX_PHOTO_SIDE = 1024;
export const MAX_PHOTO_BYTES = 300_000;

// Names that could pass for the product or its staff.
const RESERVED = new Set(['about', 'account', 'admin', 'administrator', 'abuse', 'api', 'billing', 'bot', 'contact', 'deleted', 'everyone', 'help', 'helpdesk', 'info', 'legal', 'mod', 'moderator', 'news', 'nobody', 'null', 'official', 'owner', 'privacy', 'root', 'safety', 'security', 'service', 'settings', 'staff', 'support', 'system', 'team', 'terms', 'undefined', 'verify', 'web']);
const isReserved = (name: string) => RESERVED.has(name) || /wh[i1]sp+r+/.test(name.replaceAll('_', ''));

export function readUsername(input: unknown): string {
  const name = String(input ?? '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z][a-z0-9_]{2,29}$/.test(name)) throw new Refused(400, 'invalid_username', 'Use 3 to 30 letters, numbers or underscores, starting with a letter.');
  return name;
}

const characters = new Intl.Segmenter('bn', { granularity: 'grapheme' });
/** Tidies text people typed. Counts what they see as characters, so Bangla is not cut short. */
function readText(input: unknown, max: number, lines: boolean): string | null {
  if (typeof input !== 'string' || input.length > max * 10) return null;
  // Control characters, and marks that reverse the direction of text, can disguise a name. Bangla joiners stay.
  const text = input.normalize('NFC').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(lines ? /[^\P{Cc}\n]/gu : /\p{Cc}/gu, ' ').replace(lines ? /[^\S\n]+/g : /\s+/g, ' ').trim();
  return [...characters.segment(text)].length <= max ? text : null;
}

export async function limit(ctx: Context, name: string, max: number) {
  const hour = new Date(Math.floor(ctx.now().getTime() / 3_600_000) * 3_600_000);
  const { used } = (await ctx.db.query('INSERT INTO limits VALUES ($1, $2, 1) ON CONFLICT (name, hour) DO UPDATE SET used = limits.used + 1 RETURNING used', [name, hour])).rows[0];
  if (used > max) throw new Refused(429, 'too_many_requests', 'Please wait a while and try again.', { retryAfter: Math.ceil((hour.getTime() + 3_600_000 - ctx.now().getTime()) / 1000) });
}

async function read(db: Queryable, accountId: string) {
  const r = (await db.query(`SELECT p.display_name, p.bio, p.photo_id, u.name, u.chosen_at FROM accounts a LEFT JOIN profiles p ON p.account_id = a.id
    LEFT JOIN usernames u ON u.account_id = a.id AND u.released_at IS NULL WHERE a.id = $1`, [accountId])).rows[0];
  return {
    name: r.display_name as string | null, bio: (r.bio ?? '') as string, photo: r.photo_id as string | null, username: r.name as string | null,
    usernameChangeAfter: r.chosen_at ? new Date(r.chosen_at.getTime() + CHANGE_AFTER).toISOString() : null,
  };
}
export const ownProfile = (ctx: Context, me: Phone) => read(ctx.db, me.accountId);

/** Whether a name can be taken. Says nothing about who has it. */
export async function checkUsername(ctx: Context, me: Phone, input: string) {
  await limit(ctx, 'check:' + me.accountId, CHECKS_PER_HOUR);
  const name = readUsername(input);
  if (isReserved(name)) return { available: false };
  const held = (await ctx.db.query('SELECT 1 FROM usernames WHERE name = $1 AND account_id <> $2 AND (released_at IS NULL OR released_at > $3)', [name, me.accountId, new Date(ctx.now().getTime() - NAME_HELD)])).rowCount;
  return { available: !held };
}

/** Changes only what is given, and all of it or nothing. */
export async function editProfile(ctx: Context, me: Phone, input: { name?: unknown; bio?: unknown; username?: unknown }) {
  await limit(ctx, 'edit:' + me.accountId, CHANGES_PER_HOUR);
  const name = input.name === undefined ? undefined : readText(input.name, MAX_NAME, false);
  if (name === null || (name !== undefined && !/[\p{L}\p{N}\p{P}\p{S}]/u.test(name))) throw new Refused(400, 'invalid_name', `Use 1 to ${MAX_NAME} characters.`);
  const bio = input.bio === undefined ? undefined : readText(input.bio, MAX_BIO, true);
  if (bio === null) throw new Refused(400, 'invalid_bio', `Use up to ${MAX_BIO} characters.`);
  const username = input.username === undefined ? undefined : readUsername(input.username);

  return inTransaction(ctx.db, async (tx) => {
    if (username !== undefined) await takeUsername(ctx, tx, me.accountId, username);
    await tx.query(`INSERT INTO profiles (account_id, display_name, bio) VALUES ($1, $2, coalesce($3, ''))
      ON CONFLICT (account_id) DO UPDATE SET display_name = coalesce($2, profiles.display_name), bio = coalesce($3, profiles.bio)`, [me.accountId, name ?? null, bio ?? null]);
    return read(tx, me.accountId);
  });
}

async function takeUsername(ctx: Context, tx: Queryable, accountId: string, name: string) {
  const now = ctx.now(), taken = () => new Refused(409, 'username_taken', 'This username is not available.');
  await tx.query('SELECT pg_advisory_xact_lock(7303)'); // changes are rare, and two people swapping names must not block each other
  const mine = (await tx.query('SELECT name, chosen_at FROM usernames WHERE account_id = $1 AND released_at IS NULL', [accountId])).rows[0];
  if (mine?.name === name) return; // a repeated request
  if (isReserved(name)) throw taken();
  if (mine && mine.chosen_at.getTime() + CHANGE_AFTER > now.getTime()) {
    throw new Refused(409, 'username_too_soon', 'A username can be changed once every 14 days.', { changeAfter: new Date(mine.chosen_at.getTime() + CHANGE_AFTER).toISOString() });
  }
  await tx.query('UPDATE usernames SET released_at = $2 WHERE account_id = $1 AND released_at IS NULL', [accountId, now]);
  const got = await tx.query(`INSERT INTO usernames VALUES ($1, $2, $3) ON CONFLICT (name) DO UPDATE SET account_id = $2, chosen_at = $3, released_at = NULL
    WHERE usernames.released_at IS NOT NULL AND (usernames.account_id = $2 OR usernames.released_at <= $4)`, [name, accountId, now, new Date(now.getTime() - NAME_HELD)]);
  if (!got.rowCount) throw taken();
}

export async function setPhoto(ctx: Context, me: Phone, photo: unknown) {
  await limit(ctx, 'edit:' + me.accountId, CHANGES_PER_HOUR);
  if (!Buffer.isBuffer(photo) || !isPlainJpeg(photo)) throw new Refused(400, 'invalid_photo', 'This photo cannot be used. Please choose another one.');
  const id = randomUUID();
  await ctx.db.query('INSERT INTO profiles (account_id, photo_id, photo) VALUES ($1, $2, $3) ON CONFLICT (account_id) DO UPDATE SET photo_id = $2, photo = $3', [me.accountId, id, photo]);
  return { photo: id };
}
export async function removePhoto(ctx: Context, me: Phone) {
  await ctx.db.query('UPDATE profiles SET photo_id = NULL, photo = NULL WHERE account_id = $1', [me.accountId]);
  return {};
}
export async function ownPhoto(ctx: Context, me: Phone): Promise<Buffer> {
  const photo = (await ctx.db.query('SELECT photo FROM profiles WHERE account_id = $1', [me.accountId])).rows[0]?.photo;
  if (!photo) throw new Refused(404, 'no_photo', 'There is no photo.');
  return photo;
}

/** A JPEG of a sensible size, without hidden details such as the place where it was taken. The app prepares it so. */
function isPlainJpeg(b: Buffer): boolean {
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return false;
  for (let at = 2, sized = false; at + 4 <= b.length;) {
    if (b[at] !== 0xff) return false;
    const kind = b[at + 1]!, length = b.readUInt16BE(at + 2);
    if (kind === 0xda) return sized;
    if (length < 2 || kind === 0xe1 || kind === 0xed || kind === 0xfe) return false; // location, captions, comments
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) {
      if (at + 9 > b.length) return false;
      const height = b.readUInt16BE(at + 5), width = b.readUInt16BE(at + 7);
      if (!height || !width || height > MAX_PHOTO_SIDE || width > MAX_PHOTO_SIDE) return false;
      sized = true;
    }
    at += 2 + length;
  }
  return false;
}
