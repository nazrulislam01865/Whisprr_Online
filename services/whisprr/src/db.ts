import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';
import { NAME_HELD } from './directory.ts';

export type Db = pg.Pool;
export type Queryable = Pick<pg.Pool, 'query'>;

export function connect(url: string, onLost: (e: Error) => void = () => {}): Db {
  const db = new pg.Pool({ connectionString: url, max: 10 });
  // Without this, one idle connection lost in a database restart would stop the whole service.
  db.on('error', onLost);
  return db;
}

export async function inTransaction<T>(db: Db, work: (tx: pg.PoolClient) => Promise<T>): Promise<T> {
  const tx = await db.connect();
  try {
    await tx.query('BEGIN');
    const result = await work(tx);
    await tx.query('COMMIT');
    return result;
  } catch (e) {
    await tx.query('ROLLBACK');
    throw e;
  } finally {
    tx.release();
  }
}

/** Applies new files from migrations/ in order. Safe when several copies of the service start together. */
export async function migrate(db: Db): Promise<void> {
  const folder = new URL('../migrations/', import.meta.url);
  await inTransaction(db, async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(7301)');
    await tx.query('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY)');
    const done = new Set((await tx.query('SELECT name FROM migrations')).rows.map((r) => r.name));
    for (const name of readdirSync(folder).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await tx.query(readFileSync(new URL(name, folder), 'utf8'));
      await tx.query('INSERT INTO migrations VALUES ($1)', [name]);
    }
  });
}

/** Deletes everything past its time. */
export async function removeExpired(db: Db, now: Date): Promise<void> {
  for (const table of ['sms_codes', 'login_tickets', 'browser_approvals', 'kept_backups', 'oidc_state']) {
    await db.query(`DELETE FROM ${table} WHERE expires_at <= $1`, [now]);
  }
  await db.query('DELETE FROM sms_sends WHERE sent_at < $1', [new Date(now.getTime() - 86_400_000)]);
  await db.query('DELETE FROM limits WHERE hour < $1', [new Date(now.getTime() - 3_600_000)]);
  await db.query('DELETE FROM usernames WHERE released_at <= $1', [new Date(now.getTime() - NAME_HELD)]);
}
