import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BudgetStore } from '../src/store.js';
import { BudgetBackups, encodeBackup, decodeBackup } from '../src/backup.js';
import { createServer } from '../src/server.js';
import { checkOverviewRequest } from '../src/ingress-access.js';
import { seedBackupFixture, rawRows, backupMonths } from './backup-fixture.js';

function environment(t) {
  const directory = mkdtempSync(path.join(tmpdir(), 'smart-budget-backup-'));
  const store = new BudgetStore(path.join(directory, 'budget.sqlite'));
  const backups = new BudgetBackups(store, path.join(directory, 'backups'));
  t.after(() => {
    store.close();
    assert.equal(path.dirname(directory), path.resolve(tmpdir()));
    assert.match(path.basename(directory), /^smart-budget-backup-/);
    rmSync(directory, { recursive: true, force: true });
  });
  return { store, backups, directory };
}
const views = (store) => ({
  months: backupMonths.map((m) => store.get(m)),
  ledgers: ['2028', '2029', '2030', '2031'].map((y) => store.ledger(y)),
  inherited: store.get('2030-02'),
});

test('complete backup round-trip preserves every raw value, legacy JSON, revisions, locks and ledger through restart', (t) => {
  const { store, backups, directory } = environment(t);
  seedBackupFixture(store);
  assert.ok(existsSync(path.join(directory, 'budget.sqlite-wal')));
  const before = rawRows(store),
    beforeViews = views(store);
  const backup = JSON.parse(JSON.stringify(backups.export()));
  assert.deepEqual(decodeBackup(backup), before);
  assert.deepEqual(rawRows(store), before, 'Export must not write or normalize history');
  store.save('2031-04', { people: [], accounts: [], items: [] }, store.get('2031-04').revision);
  store.save('2035-01', { people: [], accounts: [], items: [] }, store.get('2035-01').revision);
  const replaced = rawRows(store);
  const result = backups.restore(backup, backups.info().revision);
  assert.equal(result.months, 8);
  assert.deepEqual(decodeBackup(JSON.parse(backups.recovery(result.recoveryBackup))), replaced);
  assert.deepEqual(rawRows(store), before);
  assert.deepEqual(views(store), beforeViews);
  const reopened = new BudgetStore(path.join(directory, 'budget.sqlite'));
  try {
    assert.deepEqual(rawRows(reopened), before);
    assert.deepEqual(views(reopened), beforeViews);
  } finally {
    reopened.close();
  }
  assert.equal(backups.info().recoveryBackup, result.recoveryBackup);
});

test('restore into an empty installation includes all data and empty backups are complete valid backups', (t) => {
  const source = environment(t),
    target = environment(t);
  seedBackupFixture(source.store);
  target.backups.restore(source.backups.export(), target.backups.info().revision);
  assert.deepEqual(rawRows(target.store), rawRows(source.store));
  const empty = encodeBackup([]);
  const old = rawRows(target.store);
  const result = target.backups.restore(empty, target.backups.info().revision);
  assert.deepEqual(rawRows(target.store), []);
  assert.deepEqual(decodeBackup(JSON.parse(target.backups.recovery(result.recoveryBackup))), old);
});

test('corrupt, incomplete, duplicate, inconsistent and future backups leave existing data untouched', (t) => {
  const { store, backups } = environment(t);
  seedBackupFixture(store);
  const before = rawRows(store),
    original = backups.export();
  const cases = [
    null,
    [],
    {},
    { ...original, version: 2 },
    { ...original, databaseVersion: 99 },
    { ...original, checksum: 'broken' },
  ];
  for (const mutate of [
    (rows) => rows.push(rows[0]),
    (rows) => (rows[0].revision = 0),
    (rows) => delete rows[0].updated_at,
    (rows) => (rows[0].snapshot = 'null'),
    (rows) => (rows[0].state = '{}'),
    (rows) => (rows[0].month = '2030-13'),
    (rows) =>
      (rows[1].snapshot = JSON.stringify({ ...JSON.parse(rows[1].snapshot), pool: 'wrong' })),
  ]) {
    const rows = structuredClone(before);
    mutate(rows);
    cases.push(encodeBackup(rows));
  }
  for (const backup of cases) {
    assert.throws(() => backups.restore(backup, backups.info().revision));
    assert.deepEqual(rawRows(store), before);
  }
});

test('stale restore, unavailable safety-copy storage and transaction failure preserve current data', (t) => {
  const { store, backups, directory } = environment(t);
  seedBackupFixture(store);
  const backup = backups.export(),
    revision = backups.info().revision;
  store.save('2031-04', { people: [], accounts: [], items: [] }, store.get('2031-04').revision);
  const before = rawRows(store);
  assert.throws(() => backups.restore(backup, revision), { status: 409 });
  writeFileSync(path.join(directory, 'blocked'), 'not a directory');
  const blocked = new BudgetBackups(store, path.join(directory, 'blocked', 'backups'));
  assert.throws(() => blocked.restore(backup, backups.info().revision));
  assert.deepEqual(rawRows(store), before);
  const prepare = store.db.prepare.bind(store.db);
  let inserted = 0;
  store.db.prepare = (sql) => {
    const statement = prepare(sql);
    return sql.startsWith('INSERT INTO months')
      ? {
          run(...args) {
            if (++inserted === 2) throw new Error('simulated disk failure');
            return statement.run(...args);
          },
        }
      : statement;
  };
  assert.throws(() => backups.restore(backup, backups.info().revision), /simulated disk failure/);
  store.db.prepare = prepare;
  assert.deepEqual(rawRows(store), before, 'Partial import must roll back');
  const files = readdirSync(path.join(directory, 'backups'));
  assert.equal(files.length, 1);
  assert.deepEqual(
    decodeBackup(JSON.parse(readFileSync(path.join(directory, 'backups', files[0])))),
    before,
  );
});

test('unknown database schema is refused instead of exporting or dropping unknown data', (t) => {
  const { store, backups } = environment(t);
  seedBackupFixture(store);
  const backup = backups.export();
  store.db.exec("CREATE TABLE sqliteFuture(value TEXT); INSERT INTO sqliteFuture VALUES ('keep')");
  assert.throws(() => backups.export(), /skema/);
  assert.throws(() => backups.restore(backup, ''), /skema/);
  assert.equal(store.db.prepare('SELECT value FROM sqliteFuture').get().value, 'keep');
});

test('complete multi-month backups larger than the normal 4 MB budget limit can be uploaded intact', async (t) => {
  const { store } = environment(t);
  seedBackupFixture(store);
  const row = rawRows(store)[0],
    state = JSON.parse(row.state);
  state.historicalExtra = 'æ'.repeat(2_100_000);
  store.db.prepare('UPDATE months SET state=? WHERE month=?').run(JSON.stringify(state), row.month);
  const server = createServer(store);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const backup = await (await fetch(base + '/api/backup')).json();
    const info = await (await fetch(base + '/api/backup/status')).json();
    const before = rawRows(store),
      body = JSON.stringify({ backup, revision: info.revision });
    assert.ok(Buffer.byteLength(body) > 4_000_000);
    const response = await fetch(base + '/api/backup/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Budget-Request': '1' },
      body,
    });
    assert.equal(response.status, 200);
    assert.deepEqual(rawRows(store), before);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('HTTP backup is one file, restore is protected, and old tabs cannot overwrite restored or restarted data', async (t) => {
  const { store, backups } = environment(t);
  seedBackupFixture(store);
  let server = createServer(store);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  let base = `http://127.0.0.1:${server.address().port}`;
  const request = (route, body, headers = {}) =>
    fetch(
      base + route,
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Budget-Request': '1', ...headers },
            body: JSON.stringify(body),
          },
    );
  try {
    const response = await request('/api/backup');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-disposition'), /^attachment;/);
    const backup = await response.json(),
      before = rawRows(store);
    const stale = await (await request('/api/months/2031-02')).json();
    const info = await (await request('/api/backup/status')).json();
    for (const headers of [
      { 'X-Budget-Request': '' },
      { Origin: 'https://example.invalid' },
      { 'Sec-Fetch-Site': 'cross-site' },
    ])
      assert.equal(
        (await request('/api/backup/restore', { backup, revision: info.revision }, headers)).status,
        403,
      );
    assert.equal(
      (await request('/api/backup/restore', { backup, revision: info.revision })).status,
      200,
    );
    assert.deepEqual(rawRows(store), before);
    assert.equal(
      (await request('/api/backup/restore', { backup, revision: info.revision })).status,
      409,
    );
    const write = () =>
      fetch(base + '/api/months/2031-02', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'X-Budget-Request': '1' },
        body: JSON.stringify({ state: stale.state, revision: stale.revision }),
      });
    assert.equal((await write()).status, 409);
    const latest = await (await request('/api/months/2031-02')).json();
    assert.notEqual(latest.revision, stale.revision);
    await new Promise((r) => server.close(r));
    server = createServer(store);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
    stale.revision = latest.revision;
    assert.equal((await write()).status, 409);
    assert.deepEqual(rawRows(store), before);
    const recovery = backups.info().recoveryBackup;
    assert.deepEqual(
      decodeBackup(await (await request('/api/backup/recovery/' + recovery)).json()),
      before,
    );
    assert.equal((await request('/api/backup/recovery/unknown.json')).status, 404);
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('overview-only users cannot download, inspect or restore backups through the API', () => {
  for (const route of [
    '/api/backup',
    '/api/backup/status',
    '/api/backup/recovery/file.json',
    '/api/backup/restore',
  ])
    for (const method of ['GET', 'POST'])
      assert.throws(
        () => checkOverviewRequest({ method }, route, { overviewOnly: true, canEdit: false }),
        { status: 403 },
      );
});
