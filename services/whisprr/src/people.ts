// Finding people, and what others may see of them.
import type { Context, Phone } from './context.ts';
import { limit, readUsername } from './directory.ts';
import { Refused } from './errors.ts';

const SEARCHES_PER_HOUR = 60, LOOKUPS_PER_HOUR = 1000, PHOTOS_PER_HOUR = 1000;
export const MAX_CHATS = 20;

/** Someone with exactly this username. Shows only what a message request shows. */
export async function findPerson(ctx: Context, me: Phone, input: string) {
  await limit(ctx, 'search:' + me.accountId, SEARCHES_PER_HOUR);
  const found = (await ctx.db.query(`SELECT a.id, a.matrix_name, p.display_name FROM usernames u JOIN accounts a ON a.id = u.account_id LEFT JOIN profiles p ON p.account_id = a.id
    WHERE u.name = $1 AND u.released_at IS NULL`, [readUsername(input)])).rows[0];
  if (!found) throw new Refused(404, 'no_person', 'Nobody has this username.');
  return { id: `@${found.matrix_name}:${ctx.config.serverName}`, name: found.display_name as string | null, username: readUsername(input), me: found.id === me.accountId };
}

/** The other person in each one-to-one chat. Chats the caller has no part in are left out. */
export async function peopleIn(ctx: Context, me: Phone, input: { chats?: unknown }) {
  const chats = input.chats;
  if (!Array.isArray(chats) || chats.length > MAX_CHATS || !chats.every(isChat)) throw new Refused(400, 'invalid_chats', `Name up to ${MAX_CHATS} chats.`);
  await limit(ctx, 'people:' + me.accountId, LOOKUPS_PER_HOUR);
  const people: Record<string, { id: string; name: string | null; username: string | null; photo: string | null }> = {};
  await Promise.all([...new Set(chats)].map(async (chat) => {
    const other = await otherIn(ctx, me, chat);
    const r = other && (await ctx.db.query(`SELECT p.display_name, p.photo_id, u.name FROM accounts a LEFT JOIN profiles p ON p.account_id = a.id
      LEFT JOIN usernames u ON u.account_id = a.id AND u.released_at IS NULL WHERE a.matrix_name = $1`, [other.name])).rows[0];
    if (r) people[chat] = { id: `@${other.name}:${ctx.config.serverName}`, name: r.display_name, username: r.name, photo: other.together ? r.photo_id : null };
  }));
  return { people };
}

export async function photoIn(ctx: Context, me: Phone, chat: string): Promise<Buffer> {
  await limit(ctx, 'photo:' + me.accountId, PHOTOS_PER_HOUR);
  const other = isChat(chat) ? await otherIn(ctx, me, chat) : null;
  const photo = other?.together && (await ctx.db.query('SELECT p.photo FROM profiles p JOIN accounts a ON a.id = p.account_id WHERE a.matrix_name = $1', [other.name])).rows[0]?.photo;
  if (!photo) throw new Refused(404, 'no_photo', 'There is no photo.');
  return photo;
}

const isChat = (id: unknown): id is string => typeof id === 'string' && /^![\w:.-]{1,254}$/.test(id);

/** Asks the message server as the caller, so it answers only about chats they are in or invited to. */
async function otherIn(ctx: Context, me: Phone, chat: string): Promise<{ name: string; together: boolean } | null> {
  const own = `@${me.name}:${ctx.config.serverName}`, nameOf = (id: string) => id.slice(1).split(':')[0]!;
  try {
    const members = (await ctx.messages.request(me.token, 'GET', `/_matrix/client/v3/rooms/${encodeURIComponent(chat)}/members`))?.chunk as { state_key: string; content: { membership: string } }[] | undefined;
    const others = members?.filter((m) => m.state_key !== own) ?? [];
    const joined = (m?: { content: { membership: string } }) => m?.content.membership === 'join';
    return others.length === 1 ? { name: nameOf(others[0]!.state_key), together: joined(others[0]) && joined(members!.find((m) => m.state_key === own)) } : null;
  } catch (e: any) {
    if (e.status !== 403) throw e;
  }
  // Not a member. The person may have been invited, and then only the invitation itself can be read.
  const none = { types: [] }, filter = { presence: none, account_data: none, room: { rooms: [chat], timeline: { limit: 1, types: [] }, ephemeral: none, account_data: none } };
  const seen = await ctx.messages.request(me.token, 'GET', '/_matrix/client/v3/sync?timeout=0&filter=' + encodeURIComponent(JSON.stringify(filter)));
  const invited = seen?.rooms?.invite?.[chat]?.invite_state?.events?.find((e: any) => e.type === 'm.room.member' && e.state_key === own && e.content?.membership === 'invite');
  return invited ? { name: nameOf(invited.sender), together: false } : null;
}
