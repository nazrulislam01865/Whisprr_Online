import assert from 'node:assert/strict';
import { test } from 'node:test';
import { service } from './setup.ts';

test('the service survives losing its database connections', async (t) => {
  const s = await service(); t.after(s.close);
  assert.equal((await s.call('GET', '/health')).status, 200);
  const other = await s.ctx.db.connect();
  await other.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()');
  other.release();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal((await s.call('GET', '/health')).status, 200);
});
