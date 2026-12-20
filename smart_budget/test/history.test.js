import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { BudgetStore } from '../src/store.js';
import { createServer } from '../src/server.js';
import { historyMonths, readHistory } from '../src/history.js';
import { checkOverviewRequest } from '../src/ingress-access.js';
import { historyRows, historyValues, monthsInYear } from '../public/history-data.js';
import { fixture } from './fixtures.js';
import { seedBackupFixture, rawRows } from './backup-fixture.js';

test('history returns stored full amounts and frozen monthly amounts without altering any history or ledger', () => {
  const store = new BudgetStore(':memory:');
  try {
    seedBackupFixture(store);
    const snapshot = JSON.parse(
      store.db.prepare('SELECT snapshot FROM months WHERE month=?').get('2030-01').snapshot,
    );
    snapshot.lines[0].monthlyAmount = 654321;
    store.db
      .prepare('UPDATE months SET snapshot=? WHERE month=?')
      .run(JSON.stringify(snapshot, null, 2), '2030-01');
    const before = rawRows(store),
      ledger = store.ledger('2030');
    assert.deepEqual(
      historyMonths(store.db).months,
      before.map((row) => row.month),
    );
    const result = readHistory(store.db, ['2030-02', '2030-01', '2030-01', '2031-02']);
    assert.equal(result.months.length, 3);
    assert.equal(result.months[0].items[0].monthlyAmount, 654321);
    assert.equal(result.months[0].items[0].amount, snapshot.lines[0].amount);
    assert.equal(result.months[0].closed, true);
    assert.deepEqual(result.months[1], {
      month: '2030-02',
      saved: false,
      closed: false,
      items: [],
    });
    const open = store.get('2031-02').result.lines[0];
    assert.equal(result.months[2].items[0].amount, open.amount);
    assert.equal(result.months[2].items[0].monthlyAmount, open.monthlyAmount);
    assert.deepEqual(rawRows(store), before);
    assert.deepEqual(store.ledger('2030'), ledger);
    assert.deepEqual(readHistory(store.db, []), { months: [] });
    for (const months of [['invalid'], ['2199-13'], Array(13).fill('2030-01')])
      assert.throws(() => readHistory(store.db, months));
    assert.deepEqual(rawRows(store), before);
  } finally {
    store.close();
  }
});

test('nominal annual bill, monthly provisions and payment-month budgets remain distinct', () => {
  const store = new BudgetStore(':memory:');
  try {
    const state = fixture();
    state.items = [
      {
        ...state.items[0],
        amount: 1_200_000,
        interval: 12,
        startMonth: '2030-01',
        mode: 'monthly',
      },
    ];
    for (const month of ['2030-01', '2030-02']) store.save(month, state, store.get(month).revision);
    state.items[0].mode = 'due';
    store.save('2030-03', state, store.get('2030-03').revision);
    const months = ['2030-01', '2030-02', '2030-03'];
    const row = historyRows(readHistory(store.db, months).months)[0];
    assert.deepEqual(historyValues(row, months, 'amount'), [1_200_000, 1_200_000, 1_200_000]);
    assert.deepEqual(historyValues(row, months, 'monthlyAmount'), [100_000, 100_000, 0]);
    assert.throws(() => historyValues(row, months, 'wrong'));
  } finally {
    store.close();
  }
});

test('same item id retains renamed history while separate identically named items remain separate and missing is not zero', () => {
  const records = [
    {
      month: '2029-01',
      saved: true,
      items: [
        { id: 'one', name: 'Ældre navn', accountName: 'Konto A', amount: 0, monthlyAmount: 0 },
      ],
    },
    { month: '2029-02', saved: true, items: [] },
    {
      month: '2030-01',
      saved: true,
      items: [
        { id: 'one', name: 'Nyt navn', accountName: 'Konto B', amount: 100, monthlyAmount: 50 },
        { id: 'two', name: 'Nyt navn', accountName: 'Konto B', amount: 200, monthlyAmount: 100 },
      ],
    },
    { month: '2030-02', saved: false, items: [] },
  ];
  const rows = historyRows(records),
    one = rows.find((row) => row.id === 'one');
  assert.equal(rows.length, 2);
  assert.equal(one.name, 'Nyt navn');
  assert.equal(one.accountName, 'Konto B');
  assert.deepEqual(
    historyValues(
      one,
      records.map((record) => record.month),
      'amount',
    ),
    [0, null, 100, null],
  );
  assert.deepEqual(
    monthsInYear('2030'),
    Array.from({ length: 12 }, (_, i) => '2030-' + String(i + 1).padStart(2, '0')),
  );
});

test('history HTTP endpoints and local Chart.js asset are read-only and refuse invalid requests', async () => {
  const store = new BudgetStore(':memory:');
  seedBackupFixture(store);
  const before = rawRows(store),
    server = createServer(store);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const index = await (await fetch(base + '/api/history')).json();
    assert.deepEqual(
      index.months,
      before.map((row) => row.month),
    );
    const history = await (await fetch(base + '/api/history?months=2030-01,2030-02')).json();
    assert.equal(history.months[1].saved, false);
    assert.equal((await fetch(base + '/api/history?months=bad')).status, 400);
    assert.equal(
      (
        await fetch(
          base + '/api/history?months=' + monthsInYear('2030').concat('2031-01').join(','),
        )
      ).status,
      400,
    );
    assert.equal((await fetch(base + '/api/history', { method: 'POST' })).status, 404);
    for (const route of [
      '/history-view.js',
      '/history-data.js',
      '/vendor/chartjs/chart.umd.min.js',
    ]) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /javascript/);
    }
    assert.match(
      await (await fetch(base + '/vendor/chartjs/chart.umd.min.js')).text(),
      /Chart.js v4.6.3/,
    );
    assert.deepEqual(rawRows(store), before);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    store.close();
  }
});

test('overview-only access cannot read the history API', () => {
  assert.throws(
    () =>
      checkOverviewRequest({ method: 'GET' }, '/api/history', {
        overviewOnly: true,
        canEdit: false,
      }),
    { status: 403 },
  );
});

test('vendored Chart.js is the authentic pinned package bundle with preserved license and provenance', () => {
  const root = new URL('../', import.meta.url),
    file = (name) => new URL(name, root);
  const bundle = readFileSync(file('public/vendor/chartjs/chart.umd.min.js'));
  const provenance = JSON.parse(readFileSync(file('public/vendor/chartjs/provenance.json')));
  assert.equal(createHash('sha256').update(bundle).digest('hex'), provenance.sha256);
  assert.deepEqual(bundle, readFileSync(file('node_modules/chart.js/dist/chart.umd.min.js')));
  assert.match(readFileSync(file('public/vendor/chartjs/LICENSE.md'), 'utf8'), /MIT License/);
  assert.match(readFileSync(file('public/vendor/chartjs/COLOR-LICENSE.md'), 'utf8'), /MIT License/);
  const context = vm.createContext({});
  vm.runInContext(bundle.toString(), context);
  assert.equal(context.Chart.version, '4.6.3');
});
