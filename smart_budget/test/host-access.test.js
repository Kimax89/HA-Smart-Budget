import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { allowedHosts, checkHost } from '../src/host-access.js';
import { BudgetStore } from '../src/store.js';
import { createServer } from '../src/server.js';
import { fixture } from './fixtures.js';

test('standalone host identities support localhost, IPv6 and explicit proxies only', () => {
  const hosts = allowedHosts('budget.example,192.168.1.20');
  for (const host of [
    'localhost:8099',
    'LOCALHOST',
    '127.0.0.1',
    '[::1]:8099',
    'budget.example:443',
    '192.168.1.20',
  ])
    assert.doesNotThrow(() => checkHost({ headers: { host } }, hosts));
  for (const host of [
    undefined,
    '',
    'attacker.invalid',
    'localhost.attacker.invalid',
    'user@localhost',
    'localhost/path',
    'localhost:99999',
    'localhost,evil',
    'localhost%00',
    '[::2]',
    '*.example',
  ])
    assert.throws(() => checkHost({ headers: { host } }, hosts), { status: 403 });
  for (const config of [
    '*',
    'https://budget.example',
    'budget.example:443',
    'budget.example,',
    '',
  ]) {
    if (config) assert.throws(() => allowedHosts(config));
  }
});

test('untrusted Host cannot read or change budgets even with matching Origin or forwarded headers', async () => {
  const store = new BudgetStore(':memory:');
  const saved = store.save('2030-01', fixture(), store.get('2030-01').revision);
  store.save('2029-12', fixture(), store.get('2029-12').revision);
  store.setClosed('2029-12', true, store.get('2029-12').revision);
  const rows = store.db.prepare('SELECT * FROM months ORDER BY month').all();
  const server = createServer(store, { extraHosts: 'budget.example' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const request = (host, method = 'GET', route = '/api/months/2030-01') =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: server.address().port,
          path: route,
          method,
          headers: {
            Host: host,
            Origin: `http://${host}`,
            'X-Forwarded-Host': 'localhost',
            'Content-Type': 'application/json',
            'X-Budget-Request': '1',
          },
        },
        (res) => {
          res.resume();
          res.on('end', () => resolve(res.statusCode));
        },
      );
      req.on('error', reject);
      req.end(
        method === 'GET'
          ? undefined
          : JSON.stringify({ state: saved.state, revision: saved.revision }),
      );
    });
  try {
    for (const host of ['attacker.invalid', 'localhost.attacker.invalid']) {
      for (const [method, route] of [
        ['GET', '/'],
        ['GET', '/api/health'],
        ['GET', '/api/months/2030-01'],
        ['GET', '/api/ledger?year=2029'],
        ['PUT', '/api/months/2030-01'],
        ['POST', '/api/months/2030-01/close'],
        ['POST', '/api/months/2029-12/reopen'],
      ])
        assert.equal(await request(host, method, route), 403);
    }
    assert.deepEqual(store.db.prepare('SELECT * FROM months ORDER BY month').all(), rows);
    for (const host of ['localhost:8099', '127.0.0.1', '[::1]:8099', 'budget.example'])
      assert.equal(await request(host), 200);
    saved.revision = (
      await (await fetch(`http://127.0.0.1:${server.address().port}/api/months/2030-01`)).json()
    ).revision;
    assert.equal(await request('budget.example', 'PUT'), 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.close();
  }
});
