import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { calculate, validateBudget } from '../src/budget.js';
import { BudgetStore } from '../src/store.js';
import { fixture } from './fixtures.js';
import * as itemFilterHelpers from '../public/item-filters.js';

// Exercise the actual UI event handlers with a small DOM adapter and the real store.
// This verifies persistence behavior, not visual layout or browser rendering.
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
};
function harness(store, now, canEdit = true) {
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
          ? ['overview', 'people', 'accounts', 'items', 'categories', 'ledger']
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
  const control = { ledgerGates: {}, fail: false, gate: null, puts: 0, month: null };
  const fetch = async (url, options) => {
    const match = /months\/(\d{4}-\d{2})(?:\/(close|reopen))?/.exec(url);
    try {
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
      const ledgerYear = new URL(url, 'http://test').searchParams.get('year');
      if (control.ledgerGates[ledgerYear]) await control.ledgerGates[ledgerYear];
      return {
        ok: true,
        json: async () => store.ledger(new URL(url, 'http://test').searchParams.get('year')),
      };
    } catch (error) {
      return { ok: false, status: error.status, json: async () => ({ error: error.message }) };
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
    confirm: () => true,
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

const store = new BudgetStore(':memory:');
let b = store.save('2030-12', fixture(), store.get('2030-12').revision);
store.setClosed('2030-12', true, b.revision);
const ui = harness(store, '2030-11-15T12:00:00Z');
await settle();
let release;
ui.control.ledgerGates['2030'] = new Promise((r) => (release = r));
const ledgerRequest = ui.action('tab', 'ledger');
await settle();
ui.node('#month').value = '2031-01';
await ui.node('#month').emit('change');
assert.equal(vm.runInContext('ledger.year', ui.context), '2031');
release();
await ledgerRequest;
assert.equal(ui.node('#month').value, '2031-01');
assert.equal(vm.runInContext('ledger.year', ui.context), '2031');
console.log(
  'CONFIRMED stale ledger race:',
  JSON.stringify({
    selectedMonth: ui.node('#month').value,
    displayedLedger: vm.runInContext('ledger.year', ui.context),
  }),
);
store.close();
const store2 = new BudgetStore(':memory:');
store2.save('2030-01', fixture(), store2.get('2030-01').revision);
const ui2 = harness(store2, '2030-01-15T12:00:00Z');
await settle();
let latest = store2.get('2030-01');
latest.state.people[0].income += 100;
store2.save('2030-01', latest.state, latest.revision);
await ui2.action('tab', 'people');
await ui2.addPerson();
await settle();
assert.match(ui2.node('#messages').innerHTML, /anden fane/);
await ui2.node('#save').emit('click');
await settle();
assert.equal(JSON.parse(ui2.node('#conflict-draft').value).state.people.length, 3);
assert.equal(store2.get('2030-01').state.people.length, 2);
await ui2.node('#conflict-reload').emit('click');
await settle();
assert.equal(vm.runInContext('dirty', ui2.context), false);
assert.equal(vm.runInContext('state.people[0].income', ui2.context), latest.state.people[0].income);
await ui2.addPerson();
await settle();
ui2.node('#month').value = '2030-02';
await ui2.node('#month').emit('change');
assert.equal(ui2.node('#month').value, '2030-02');
assert.equal(vm.runInContext('dirty', ui2.context), false);
assert.equal(vm.runInContext('state.people.length', ui2.context), 3);
assert.equal(store2.get('2030-01').state.people.length, 3);
console.log(
  'CONFIRMED conflict recovery loop:',
  JSON.stringify({
    attempts: ui2.control.puts,
    unsavedPeople: vm.runInContext('state.people.length', ui2.context),
    storedPeople: store2.get('2030-01').state.people.length,
    selectedMonth: ui2.node('#month').value,
  }),
);
store2.close();
