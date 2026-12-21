import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from '../src/server.js';
import { captureStorage, assertStorage, largeDraft } from './storage-fixture.js';
import { calculate, validateBudget } from '../src/budget.js';
import { BudgetStore } from '../src/store.js';
import { fixture } from './fixtures.js';
import { BudgetBackups } from '../src/backup.js';
import { seedBackupFixture, rawRows } from './backup-fixture.js';
import * as itemFilterHelpers from '../public/item-filters.js';

// Exercise the actual UI event handlers with a small DOM adapter and the real store.
// This verifies persistence behavior, not visual layout or browser rendering.
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
};
test('Backup menu downloads a single complete file and restores only after confirmation', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'smart-budget-ui-backup-'));
  const store = new BudgetStore(path.join(directory, 'budget.sqlite'));
  try {
    seedBackupFixture(store);
    const backups = new BudgetBackups(store, path.join(directory, 'backups'));
    const before = rawRows(store),
      backup = backups.export();
    const ui = harness(store, '2031-02-15T12:00:00Z');
    ui.control.backups = backups;
    await settle();
    await ui.action('tab', 'backup');
    assert.match(ui.node('#content').innerHTML, /Download komplet backup/);
    assert.match(ui.node('#content').innerHTML, /Gendan alt data/);
    await ui.node('#download-backup').emit('click');
    assert.equal(ui.control.downloads, 1);
    assert.deepEqual(rawRows(store), before);
    store.save('2035-01', { people: [], accounts: [], items: [] }, store.get('2035-01').revision);
    await ui.action('tab', 'backup');
    const file = {
      name: 'fiktiv-backup.json',
      size: JSON.stringify(backup).length,
      text: async () => JSON.stringify(backup),
    };
    ui.node('#backup-file').files = [file];
    ui.node('#backup-file').emit('change');
    ui.control.confirm = false;
    await ui.node('#restore-backup').emit('click');
    assert.equal(ui.control.restores, 0);
    assert.equal(rawRows(store).length, 9);
    ui.control.confirm = true;
    await ui.node('#restore-backup').emit('click');
    assert.equal(ui.control.restores, 1);
    assert.deepEqual(rawRows(store), before);
    assert.match(ui.node('#content').innerHTML, /8 måneder er gendannet/);
    assert.match(ui.node('#content').innerHTML, /backup\/recovery/);
    assert.equal(ui.control.puts, 0, 'Navigation and backup never autosave restored history');
  } finally {
    store.close();
    assert.equal(path.dirname(directory), path.resolve(tmpdir()));
    assert.match(path.basename(directory), /^smart-budget-ui-backup-/);
    rmSync(directory, { recursive: true, force: true });
  }
});
function harness(store, now, canEdit = true, http = null) {
  const nodes = new Map();
  class Element {
    constructor() {
      this.listeners = {};
      this.value = '';
      this.innerHTML = '';
      this.dataset = {};
      this.elements = {};
      this.classList = { toggle() {} };
    }
    addEventListener(name, handler) {
      this.listeners[name] = handler;
    }
    emit(name) {
      return this.listeners[name]?.({ target: this, preventDefault() {} });
    }
    close() {
      this.open = false;
    }
    showModal() {
      this.open = true;
    }
    focus() {}
    setSelectionRange() {}
  }
  const node = (name) => {
    if (!nodes.has(name)) nodes.set(name, new Element());
    return nodes.get(name);
  };
  const document = {
    querySelector(selector) {
      if (selector === '#save' && !node('#status').innerHTML.includes('id="save"')) return null;
      return node(selector);
    },
    querySelectorAll(selector) {
      const key = /^\[data-(.+)\]$/.exec(selector)?.[1];
      if (!key) return [];
      const html =
        key === 'tab'
          ? ['overview', 'people', 'accounts', 'items', 'categories', 'ledger', 'backup']
              .map((t) => `<button data-tab="${t}">`)
              .join('')
          : node('#content').innerHTML;
      return [...html.matchAll(new RegExp(`<button[^>]*data-${key}="([^"]+)"[^>]*>`, 'g'))].map(
        (match) => {
          const id = /data-id="([^"]+)"/.exec(match[0])?.[1];
          const element = node(`action:${key}:${match[1]}:${id ?? ''}`);
          element.dataset[key] = match[1];
          if (id) element.dataset.id = id;
          return element;
        },
      );
    },
  };
  document.createElement = () => ({
    click() {
      control.downloads++;
    },
  });
  for (const name of [
    'name',
    'income',
    'allocation',
    'value',
    'amount',
    'accountId',
    'kind',
    'personId',
    'interval',
    'mode',
    'startMonth',
    'paymentDay',
    'categoryName',
    'ownerId',
    'icon',
  ])
    node('#edit-form').elements[name] = new Element();
  const window = new Element();
  const preferences = new Map();
  window.localStorage = {
    getItem: (key) => preferences.get(key) ?? null,
    setItem: (key, value) => preferences.set(key, value),
  };
  const control = {
    fail: false,
    gate: null,
    puts: 0,
    month: null,
    downloads: 0,
    backups: null,
    confirm: true,
    restores: 0,
  };
  const fetch = async (url, options) => {
    if (http) return globalThis.fetch(new URL(url, http), options);
    const match = /months\/(\d{4}-\d{2})(?:\/(close|reopen))?/.exec(url);
    try {
      if (url.includes('/api/backup')) {
        if (!canEdit) throw new Error('Kun Overblikket');
        let result;
        if (url.endsWith('/status')) result = control.backups.info();
        else if (url.endsWith('/restore')) {
          control.restores++;
          const data = JSON.parse(options.body);
          result = control.backups.restore(data.backup, data.revision);
        } else result = control.backups.export();
        return {
          ok: true,
          json: async () => structuredClone(result),
          blob: async () => JSON.stringify(result),
        };
      }
      if (match) {
        control.month ??= match[1];
        const data = options.body ? JSON.parse(options.body) : null;
        let result;
        if (options.method === 'PUT') {
          control.puts++;
          if (control.gate) await control.gate;
          if (control.fail) throw new Error('Test: forbindelse afbrudt');
          result = store.save(match[1], data.state, data.revision);
        } else if (options.method === 'POST')
          result = store.setClosed(match[1], match[2] === 'close', data.revision);
        else {
          result = store.get(match[1]);
          result.permissions = { canEdit, overviewOnly: !canEdit };
          if (!canEdit) {
            delete result.state;
            delete result.revision;
          }
        }
        return { ok: true, json: async () => structuredClone(result) };
      }
      return {
        ok: true,
        json: async () => store.ledger(new URL(url, 'http://test').searchParams.get('year')),
      };
    } catch (error) {
      return { ok: false, json: async () => ({ error: error.message }) };
    }
  };
  const context = vm.createContext({
    Date: now
      ? class extends Date {
          constructor(...args) {
            super(...(args.length ? args : [now]));
          }
        }
      : Date,
    document,
    window,
    calculate,
    ...itemFilterHelpers,
    validateBudget,
    fetch,
    structuredClone,
    crypto: webcrypto,
    console,
    confirm: () => control.confirm,
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL() {} },
    setTimeout: () => 0,
    clearTimeout() {},
  });
  let source = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  source = source.replace(/^import[\s\S]*?;\r?\n/gm, '');
  vm.runInContext(source, context);
  return {
    context,
    node,
    control,
    window,
    preferences,
    action: (kind, value, id = '') => node(`action:${kind}:${value}:${id}`).emit('click'),
    async addPerson() {
      await this.action('add', 'people');
      Object.assign(node('#edit-form').elements.name, { value: 'Testperson' });
      Object.assign(node('#edit-form').elements.income, { value: '12345,67' });
      Object.assign(node('#edit-form').elements.allocation, { value: 'auto' });
      node('#edit-form').emit('submit');
    },
  };
}

for (const failure of ['locked', 'readonly', 'full'])
  test(`real HTTP ${failure} failure never reports Gemt, retains draft, and retry preserves history`, async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'budget-autosave-storage-'));
    const filename = path.join(directory, 'budget.sqlite');
    const store = new BudgetStore(filename);
    const other = new DatabaseSync(filename);
    seedBackupFixture(store);
    let before;
    const server = createServer(store);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const ui = harness(
      store,
      '2030-03-15T12:00:00Z',
      true,
      `http://127.0.0.1:${server.address().port}/`,
    );
    const waitFor = async (expression) => {
      for (let attempt = 0; attempt < 300; attempt++) {
        if (vm.runInContext(expression, ui.context)) return;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert.fail(`UI condition was not met: ${expression}`);
    };
    try {
      await waitFor('Boolean(loaded)');
      await vm.runInContext('state.people[0].income += 100; dirty = true; save()', ui.context);
      assert.equal(ui.node('#toast').textContent, 'Ændringer gemt.');
      assert.equal(ui.node('#toast').hidden, false);
      before = captureStorage(store);
      store.db.exec('PRAGMA busy_timeout=1');
      if (failure === 'locked') other.exec('BEGIN IMMEDIATE');
      if (failure === 'readonly') store.db.exec('PRAGMA query_only=ON');
      if (failure === 'full')
        store.db.exec(
          `PRAGMA max_page_count=${store.db.prepare('PRAGMA page_count').get().page_count}`,
        );
      ui.context.storageDraft = largeDraft(store);
      await vm.runInContext('state = storageDraft; dirty = true; save()', ui.context);
      assert.match(ui.node('#status').innerHTML, /Kunne ikke gemme/);
      assert.notEqual(ui.node('#toast').textContent, 'Ændringer gemt.');
      assert.equal(vm.runInContext('dirty', ui.context), true);
      assert.equal(vm.runInContext('state.items.length', ui.context), 2000);
      let warned = false;
      ui.window.listeners.beforeunload({
        preventDefault() {
          warned = true;
        },
      });
      assert.equal(warned, true);
      assertStorage(store, before);
      if (other.isTransaction) other.exec('ROLLBACK');
      store.db.exec('PRAGMA query_only=OFF; PRAGMA max_page_count=1073741823');
      await vm.runInContext('save()', ui.context);
      assert.match(ui.node('#status').innerHTML, />Gemt</);
      assert.equal(vm.runInContext('dirty', ui.context), false);
      assert.equal(store.get('2030-03').state.items.length, 2000);
      const after = captureStorage(store);
      assert.deepEqual(
        after.rows.filter((row) => row.month !== '2030-03'),
        before.rows.filter((row) => row.month !== '2030-03'),
      );
      assert.deepEqual(after.ledgers, before.ledgers);
    } finally {
      if (other.isTransaction) other.exec('ROLLBACK');
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      other.close();
      store.close();
      assert.equal(path.dirname(directory), path.resolve(tmpdir()));
      assert.match(path.basename(directory), /^budget-autosave-storage-/);
      rmSync(directory, { recursive: true, force: true });
    }
  });
test('filter popup applies and resets columns/account/status without changing a locked budget or ledger', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const state = fixture();
    state.payments = ['one'];
    let month = store.save('2030-01', state, store.get('2030-01').revision);
    store.setClosed('2030-01', true, month.revision);
    const original = store.db.prepare('SELECT * FROM months').all();
    const ledger = store.ledger('2030');
    const ui = harness(store, '2030-01-15T12:00:00Z');
    await settle();
    // Choose the saved historical month explicitly; startup skips a locked current month.
    ui.node('#month').value = '2030-01';
    await ui.node('#month').emit('change');
    await ui.action('tab', 'items');
    await ui.node('#item-filter-open').emit('click');
    assert.equal(ui.node('#item-filter-dialog').open, true);
    assert.match(ui.node('#item-filter-fields').innerHTML, /Vis kolonner/);
    assert.match(ui.node('#content').innerHTML, /Betales fra<\/th>/);
    await ui.node('#item-filter-close').emit('click');
    assert.equal(ui.preferences.size, 0);
    await ui.node('#item-filter-open').emit('click');
    const form = ui.node('#item-filter-form');
    form.elements.accountId = { value: 'a-account' };
    form.elements.status = { value: 'paid' };
    form.querySelectorAll = () => [{ value: 'name' }, { value: 'status' }];
    await form.emit('submit');
    assert.equal(ui.node('#item-filter-dialog').open, false);
    const filtered = ui.node('#content').innerHTML;
    assert.match(filtered, /Fælles regning A/);
    assert.doesNotMatch(filtered, /Fælles regning B|Personlig regning|Betales fra<\/th>/);
    assert.deepEqual(itemFilterHelpers.loadItemFilters(ui.window.localStorage), {
      columns: ['name', 'status'],
      accountId: 'a-account',
      status: 'paid',
    });
    ui.node('#filter').value = 'Ingen resultater';
    await ui.node('#filter').emit('input');
    await ui.node('#item-filter-open').emit('click');
    await ui.node('#item-filter-reset').emit('click');
    assert.equal(ui.node('#item-filter-dialog').open, false);
    assert.match(ui.node('#content').innerHTML, /Fælles regning B/);
    assert.match(ui.node('#content').innerHTML, /Betales fra<\/th>/);
    assert.deepEqual(
      itemFilterHelpers.loadItemFilters(ui.window.localStorage),
      itemFilterHelpers.defaultItemFilters(),
    );
    assert.equal(ui.control.puts, 0);
    assert.deepEqual(store.db.prepare('SELECT * FROM months').all(), original);
    assert.deepEqual(store.ledger('2030'), ledger);
  } finally {
    store.close();
  }
});

test('overview-only readers can navigate months without editing controls or budget changes', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const before = store.save('2030-01', fixture(), store.get('2030-01').revision);
    const ui = harness(store, '2030-01-15T12:00:00Z', false);
    await settle();
    assert.equal(ui.node('#navigation-menu').hidden, true);
    assert.equal(ui.node('#month-actions').innerHTML, '');
    assert.match(ui.node('#status').innerHTML, /Kun visning/);
    assert.doesNotMatch(ui.node('#content').innerHTML, /data-(edit|add|remove|payment)=/);
    assert.match(ui.node('#content').innerHTML, /Person A/);
    await ui.action('tab', 'people');
    assert.doesNotMatch(ui.node('#content').innerHTML, /Personer og indtægter/);
    await ui.node('#next').emit('click');
    await settle();
    assert.equal(ui.node('#month').value, '2030-02');
    assert.equal(ui.control.puts, 0);
    assert.equal(store.get('2030-01').revision, before.revision);
    assert.equal(store.get('2030-02').saved, false);
  } finally {
    store.close();
  }
});

test('startup shows next month only when current month is closed, including year rollover', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const open = harness(store, '2030-12-15T12:00:00Z');
    await settle();
    assert.equal(open.node('#month').value, '2030-12');
    let current = store.get('2030-12');
    current = store.save('2030-12', fixture(), current.revision);
    store.setClosed('2030-12', true, current.revision);
    const next = store.get('2031-01');
    store.setClosed('2031-01', true, next.revision);
    const ui = harness(store, '2030-12-15T12:00:00Z');
    await settle();
    assert.equal(ui.node('#month').value, '2031-01');
    assert.equal(store.get('2031-02').saved, false);
    ui.node('#month').value = '2030-12';
    await ui.node('#month').emit('change');
    assert.equal(ui.node('#month').value, '2030-12');
    assert.equal(ui.control.puts, 0);
  } finally {
    store.close();
  }
});

test('app automatically persists applied edits and removals, with saving and saved status', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const ui = harness(store);
    await settle();
    let release;
    ui.control.gate = new Promise((resolve) => {
      release = resolve;
    });
    await ui.addPerson();
    assert.match(ui.node('#status').innerHTML, /Gemmer…/);
    assert.notEqual(ui.node('#toast').textContent, 'Ændringer gemt.');
    assert.equal(store.get(ui.control.month).state.people.length, 0);
    release();
    await settle();
    const saved = store.get(ui.control.month);
    assert.equal(saved.state.people[0].income, 1234567);
    assert.match(ui.node('#status').innerHTML, />Gemt</);
    assert.equal(ui.node('#toast').textContent, 'Ændringer gemt.');
    assert.equal(ui.node('#toast').dataset.kind, 'success');
    assert.doesNotMatch(ui.node('#status').innerHTML, /Gem måned/);
    await ui.action('tab', 'people');
    await ui.action('remove', 'people', saved.state.people[0].id);
    await settle();
    assert.equal(store.get(ui.control.month).state.people.length, 0);
    assert.equal(ui.control.puts, 2);
  } finally {
    store.close();
  }
});
test('failed autosave retains edits, warns before unload and retries before changing month', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const ui = harness(store);
    await settle();
    ui.control.fail = true;
    await ui.addPerson();
    await settle();
    assert.match(ui.node('#status').innerHTML, /Kunne ikke gemme/);
    assert.notEqual(ui.node('#toast').textContent, 'Ændringer gemt.');
    assert.match(ui.node('#status').innerHTML, /Prøv at gemme igen/);
    let warned = false;
    ui.window.listeners.beforeunload({
      preventDefault() {
        warned = true;
      },
    });
    assert.equal(warned, true);
    const oldMonth = ui.control.month;
    ui.node('#month').value = '2099-12';
    await ui.node('#month').emit('change');
    await settle();
    assert.equal(ui.node('#month').value, oldMonth);
    assert.equal(store.get(oldMonth).state.people.length, 0);
    ui.control.fail = false;
    await ui.node('#save').emit('click');
    await settle();
    assert.equal(store.get(oldMonth).state.people[0].name, 'Testperson');
    assert.match(ui.node('#status').innerHTML, />Gemt</);
  } finally {
    store.close();
  }
});
test('autosave does not close a month; explicit close and reopen preserve the saved data', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const ui = harness(store);
    await settle();
    await ui.addPerson();
    await settle();
    assert.equal(store.get(ui.control.month).closed, false);
    await ui.node('#close-month').emit('click');
    await settle();
    assert.equal(store.get(ui.control.month).closed, true);
    assert.match(ui.node('#status').innerHTML, /Afsluttet og låst/);
    await ui.node('#close-month').emit('click');
    await settle();
    assert.equal(store.get(ui.control.month).closed, false);
    assert.equal(store.get(ui.control.month).state.people.length, 1);
  } finally {
    store.close();
  }
});

test('payment action automatically saves and can undo a month-specific payment mark', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const b = fixture();
    b.items.forEach((i) => (i.startMonth = '2000-01'));
    store.save(month, b, store.get(month).revision);
    const ui = harness(store);
    await settle();
    await ui.action('tab', 'items');
    assert.match(ui.node('#content').innerHTML, /Markér betalt/);
    await ui.action('payment', 'one');
    await settle();
    assert.deepEqual(store.get(month).state.payments, ['one']);
    assert.match(ui.node('#content').innerHTML, /payment-badge paid/);
    await ui.action('payment', 'one');
    await settle();
    assert.deepEqual(store.get(month).state.payments, []);
    await ui.action('payment', 'one');
    await settle();
    await ui.action('remove', 'items', 'one');
    await settle();
    assert.equal(
      store.get(month).state.items.some((i) => i.id === 'one'),
      false,
    );
    assert.deepEqual(store.get(month).state.payments, []);
  } finally {
    store.close();
  }
});

test('users can create a category and assign it with a payment day in the item editor', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const b = fixture();
    b.items.forEach((i) => (i.startMonth = '2000-01'));
    store.save(month, b, store.get(month).revision);
    const ui = harness(store);
    await settle();
    await ui.action('tab', 'categories');
    await ui.action('add', 'categories');
    ui.node('#edit-form').elements.name.value = 'Min kategori';
    ui.node('#edit-form').emit('submit');
    await settle();
    const category = store.get(month).state.categories[0];
    assert.equal(category.name, 'Min kategori');
    await ui.action('tab', 'items');
    await ui.action('edit', 'items', 'one');
    assert.match(ui.node('#fields').innerHTML, /name="paymentDay" value="1"/);
    const f = ui.node('#edit-form').elements;
    for (const [key, value] of Object.entries({
      name: 'Fælles regning A',
      amount: '3000',
      kind: 'shared',
      accountId: 'a-account',
      personId: '',
      interval: '1',
      mode: 'monthly',
      startMonth: '2000-01',
      paymentDay: '15',
      categoryName: category.name,
    }))
      f[key].value = value;
    ui.node('#edit-form').emit('submit');
    await settle();
    const item = store.get(month).state.items.find((i) => i.id === 'one');
    assert.equal(item.paymentDay, 15);
    assert.equal(item.categoryId, category.id);
    assert.match(ui.node('#content').innerHTML, /Min kategori/);
  } finally {
    store.close();
  }
});

function fillItem(ui, categoryName, extra = {}) {
  const fields = {
    name: 'Ny post',
    amount: '123,45',
    kind: 'shared',
    accountId: 'shared',
    personId: '',
    interval: '1',
    mode: 'monthly',
    startMonth: '2000-01',
    paymentDay: '1',
    categoryName,
    ...extra,
  };
  for (const [key, value] of Object.entries(fields))
    ui.node('#edit-form').elements[key].value = value;
}
function seedCurrentMonth(store) {
  const now = new Date(),
    month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const b = fixture();
  b.items.forEach((i) => (i.startMonth = '2000-01'));
  store.save(month, b, store.get(month).revision);
  return month;
}
test('a new item and its typed category are persisted together only on apply', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const month = seedCurrentMonth(store),
      ui = harness(store);
    await settle();
    await ui.action('tab', 'items');
    await ui.action('add', 'items');
    fillItem(ui, '  Ny kategori  ');
    assert.deepEqual(store.get(month).state.categories, []);
    assert.match(ui.node('#fields').innerHTML, /list="budget-categories"/);
    ui.node('#edit-form').emit('submit');
    await settle();
    const b = store.get(month).state;
    assert.equal(b.categories.length, 1);
    assert.equal(b.categories[0].name, 'Ny kategori');
    assert.equal(b.items.find((i) => i.name === 'Ny post').categoryId, b.categories[0].id);
  } finally {
    store.close();
  }
});
test('canceling or failing validation never creates the typed category', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const month = seedCurrentMonth(store),
      ui = harness(store);
    await settle();
    await ui.action('tab', 'items');
    await ui.action('edit', 'items', 'one');
    fillItem(ui, 'Skal ikke oprettes');
    ui.node('#cancel').emit('click');
    await settle();
    assert.deepEqual(store.get(month).state.categories, []);
    await ui.action('edit', 'items', 'one');
    fillItem(ui, 'Ugyldig post', { paymentDay: '32' });
    ui.node('#edit-form').emit('submit');
    await settle();
    assert.match(ui.node('#form-error').textContent, /Betalingsdag/);
    assert.deepEqual(store.get(month).state.categories, []);
    assert.equal(ui.control.puts, 0);
  } finally {
    store.close();
  }
});
test('typed existing category names are reused case-insensitively and empty clears the category', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const month = seedCurrentMonth(store);
    let b = store.get(month);
    b.state.categories = [{ id: 'housing', name: 'Bolig' }];
    store.save(month, b.state, b.revision);
    const ui = harness(store);
    await settle();
    await ui.action('tab', 'items');
    await ui.action('edit', 'items', 'one');
    fillItem(ui, '  bOLig  ');
    ui.node('#edit-form').emit('submit');
    await settle();
    b = store.get(month);
    assert.equal(b.state.categories.length, 1);
    assert.equal(b.state.items.find((i) => i.id === 'one').categoryId, 'housing');
    await ui.action('edit', 'items', 'one');
    fillItem(ui, '');
    ui.node('#edit-form').emit('submit');
    await settle();
    b = store.get(month);
    assert.equal(b.state.items.find((i) => i.id === 'one').categoryId, null);
    assert.equal(b.state.categories.length, 1);
  } finally {
    store.close();
  }
});
test('failed autosave and retry cannot create an orphan or duplicate category', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const month = seedCurrentMonth(store),
      ui = harness(store);
    await settle();
    await ui.action('tab', 'items');
    await ui.action('edit', 'items', 'one');
    ui.control.fail = true;
    fillItem(ui, 'Ny ved rettelse');
    ui.node('#edit-form').emit('submit');
    await settle();
    assert.deepEqual(store.get(month).state.categories, []);
    assert.equal(store.get(month).state.items.find((i) => i.id === 'one').categoryId, null);
    ui.control.fail = false;
    await ui.node('#save').emit('click');
    await settle();
    const b = store.get(month).state;
    assert.equal(b.categories.length, 1);
    assert.equal(b.items.find((i) => i.id === 'one').categoryId, b.categories[0].id);
  } finally {
    store.close();
  }
});

test('account icon chooser previews automatic icons and persists explicit choices', async () => {
  const store = new BudgetStore(':memory:');
  try {
    const month = seedCurrentMonth(store),
      ui = harness(store);
    await settle();
    await ui.action('tab', 'accounts');
    await ui.action('edit', 'accounts', 'shared');
    const f = ui.node('#edit-form').elements;
    f.ownerId.value = '';
    f.icon.value = 'auto';
    f.icon.emit('change');
    assert.equal(ui.node('#account-icon-preview').src, './icons/house.svg');
    f.ownerId.value = 'a';
    f.ownerId.emit('change');
    assert.equal(ui.node('#account-icon-preview').src, './icons/user.svg');
    f.icon.value = 'wallet';
    f.icon.emit('change');
    assert.equal(ui.node('#account-icon-preview').src, './icons/wallet.svg');
    f.name.value = 'Konto med ikon';
    ui.node('#edit-form').emit('submit');
    await settle();
    assert.equal(store.get(month).state.accounts.find((a) => a.id === 'shared').icon, 'wallet');
    await ui.action('tab', 'overview');
    const html = ui.node('#content').innerHTML;
    assert.match(html, /details class="panel account-panel"/);
    assert.match(html, /icons\/wallet.svg/);
    assert.match(html, /account-heading-total/);
  } finally {
    store.close();
  }
});
