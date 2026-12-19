import test from 'node:test';
import assert from 'node:assert/strict';
import { verifySupervisor } from '../src/ingress-access.js';
import { createServer } from '../src/server.js';
import { BudgetStore } from '../src/store.js';
import { fixture } from './fixtures.js';
test('role headers require a verified Supervisor with group filtering', async () => {
  for (const version of ['2026.10.3', '2025.11.0', '2026.10.4b1', 'garbage']) {
    await assert.rejects(
      verifySupervisor('admins', 'token', async () => ({
        ok: true,
        json: async () => ({ result: 'ok', data: { version } }),
      })),
    );
  }
  for (const version of ['2026.10.4', '2026.11.0', '2027.1.0']) {
    await verifySupervisor('admins_edit', 'token', async (url, options) => {
      assert.equal(url, 'http://supervisor/supervisor/info');
      assert.equal(options.headers.Authorization, 'Bearer token');
      return { ok: true, json: async () => ({ result: 'ok', data: { version } }) };
    });
  }
  await assert.rejects(verifySupervisor('admins', undefined));
  await assert.rejects(
    verifySupervisor('admins', 'token', async () => {
      throw new Error('offline');
    }),
  );
  await verifySupervisor('all', undefined, async () =>
    assert.fail('all must not need Supervisor API'),
  );
});
test('maximum valid Unicode budget saves and health detects an unavailable database without writes', async () => {
  const store = new BudgetStore(':memory:');
  const server = createServer(store);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const state = fixture();
    state.items = Array.from({ length: 2000 }, (_, i) => ({
      ...state.items[0],
      id: 'i' + i,
      name: '界'.repeat(120),
    }));
    const revision = (await (await fetch(base + '/api/months/2030-01')).json()).revision;
    const body = JSON.stringify({ state, revision });
    assert.ok(Buffer.byteLength(body) > 1000000);
    const response = await fetch(base + '/api/months/2030-01', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Budget-Request': '1' },
      body,
    });
    assert.equal(response.status, 200);
    assert.equal(store.get('2030-01').state.items.length, 2000);
    const rows = store.db.prepare('SELECT * FROM months').all();
    assert.equal((await fetch(base + '/api/health')).status, 200);
    assert.deepEqual(store.db.prepare('SELECT * FROM months').all(), rows);
    store.close();
    assert.equal((await fetch(base + '/api/health')).status, 503);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
