import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BudgetStore } from '../src/store.js';
import { createServer } from '../src/server.js';
import { seedBackupFixture } from './backup-fixture.js';
import { captureStorage, assertStorage, largeDraft } from './storage-fixture.js';

function directory(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'budget-storage-fault-'));
  t.after(() => {
    assert.equal(path.dirname(dir), path.resolve(tmpdir()));
    assert.match(path.basename(dir), /^budget-storage-fault-/);
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

test('real SQLITE_FULL preserves rows and accounting and keeps the original error after automatic rollback', (t) => {
  const filename = path.join(directory(t), 'budget.sqlite');
  let store = new BudgetStore(filename);
  try {
    seedBackupFixture(store);
    const before = captureStorage(store);
    const pages = store.db.prepare('PRAGMA page_count').get().page_count;
    store.db.exec(`PRAGMA max_page_count=${pages};`);
    assert.throws(
      () => store.save('2030-03', largeDraft(store), store.get('2030-03').revision),
      (error) => {
        assert.equal(error.errcode, 13, 'Return SQLITE_FULL, not a second rollback error');
        return true;
      },
    );
    assert.equal(store.db.isTransaction, false);
    assertStorage(store, before);
    store.db.exec('PRAGMA max_page_count=1073741823');
    store.close();
    store = new BudgetStore(filename);
    assertStorage(store, before);
    const saved = store.save('2030-03', largeDraft(store), store.get('2030-03').revision);
    assert.equal(saved.state.items.length, 2000);
  } finally {
    store.close();
  }
});

test('real SQLite writer lock and read-only mode reject HTTP writes without changing any saved month', async (t) => {
  const filename = path.join(directory(t), 'budget.sqlite');
  const store = new BudgetStore(filename);
  seedBackupFixture(store);
  const before = captureStorage(store);
  const other = new DatabaseSync(filename);
  const server = createServer(store);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/months/2030-03`;
  try {
    store.db.exec('PRAGMA busy_timeout=1');
    for (const failure of ['locked', 'readonly']) {
      if (failure === 'locked') other.exec('BEGIN IMMEDIATE');
      else store.db.exec('PRAGMA query_only=ON');
      for (const [month, action] of [
        ['2030-03', 'save'],
        ['2030-03', 'close'],
        ['2030-01', 'reopen'],
      ]) {
        const endpoint = base.replace('2030-03', month);
        const current = await (await fetch(endpoint)).json();
        current.state.people[0].income += 123;
        const response = await fetch(endpoint + (action === 'save' ? '' : `/${action}`), {
          method: action === 'save' ? 'PUT' : 'POST',
          headers: { 'content-type': 'application/json', 'X-Budget-Request': '1' },
          body: JSON.stringify({ state: current.state, revision: current.revision }),
        });
        assert.equal(response.status, 500);
        assert.match((await response.json()).error, /ikke gemt/);
      }
      if (failure === 'locked') other.exec('ROLLBACK');
      else store.db.exec('PRAGMA query_only=OFF');
      assertStorage(store, before);
    }
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    other.close();
    store.close();
  }
  const reopened = new BudgetStore(filename);
  try {
    assertStorage(reopened, before);
  } finally {
    reopened.close();
  }
});

for (const phase of ['before-commit', 'after-commit'])
  test(`forced process death ${phase} recovers the real WAL without losing acknowledged history`, async (t) => {
    const dir = directory(t),
      filename = path.join(dir, 'budget.sqlite'),
      evidence = path.join(dir, 'expected.json');
    let store = new BudgetStore(filename);
    seedBackupFixture(store);
    const before = captureStorage(store);
    store.close();
    const child = spawn(
      process.execPath,
      [
        fileURLToPath(new URL('./storage-crash-child.mjs', import.meta.url)),
        filename,
        evidence,
        phase,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const exited = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
    });
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Child did not reach transaction boundary')),
          15000,
        );
        let output = '',
          errors = '';
        child.stderr.on('data', (data) => {
          errors += data;
        });
        child.stdout.on('data', (data) => {
          output += data;
          if (output.includes('READY')) {
            clearTimeout(timer);
            resolve();
          }
        });
        child.once('exit', () => {
          clearTimeout(timer);
          reject(new Error(`Child exited before pause: ${errors}`));
        });
      });
      assert.ok(
        statSync(filename + '-wal').size > 65536,
        'The large transaction must have written real WAL frames, beyond a header-only startup write',
      );
      const expected =
        phase === 'after-commit' ? JSON.parse(readFileSync(evidence, 'utf8')) : before;
      if (phase === 'after-commit') {
        assert.deepEqual(
          expected.rows.filter((row) => row.month !== '2030-03'),
          before.rows.filter((row) => row.month !== '2030-03'),
        );
        assert.deepEqual(expected.ledgers, before.ledgers);
        assert.deepEqual(expected.schema, before.schema);
        assert.equal(
          JSON.parse(expected.rows.find((row) => row.month === '2030-03').state).items.length,
          2000,
        );
      }
      child.kill('SIGKILL');
      await exited;
      store = new BudgetStore(filename);
      try {
        assertStorage(store, expected);
      } finally {
        store.close();
      }
      store = new BudgetStore(filename);
      try {
        assertStorage(store, expected);
      } finally {
        store.close();
      }
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
        await exited;
      }
    }
  });
