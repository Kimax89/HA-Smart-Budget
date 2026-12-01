import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultItemFilters,
  normalizeItemFilters,
  loadItemFilters,
  saveItemFilters,
  matchesItemFilters,
} from '../public/item-filters.js';

test('filter preferences persist independently, tolerate blocked/corrupt storage and keep defaults safe', () => {
  const records = new Map();
  const storage = {
    getItem: (key) => records.get(key),
    setItem: (key, value) => records.set(key, value),
  };
  assert.deepEqual(loadItemFilters(storage), defaultItemFilters());
  const selected = { columns: ['name', 'status'], accountId: 'private', status: 'paid' };
  assert.equal(saveItemFilters(storage, selected), true);
  assert.deepEqual(loadItemFilters(storage), selected);
  assert.equal(records.size, 1);
  records.set([...records.keys()][0], '{');
  assert.deepEqual(loadItemFilters(storage), defaultItemFilters());
  assert.deepEqual(loadItemFilters(undefined), defaultItemFilters());
  assert.equal(saveItemFilters(undefined, selected), false);
  assert.deepEqual(
    normalizeItemFilters({ columns: [], status: 'invalid', accountId: '<script>' }),
    { columns: [], accountId: '', status: '' },
  );
});

test('account and payment-status filters combine, including provision-only months, without changing rows', () => {
  const rows = [
    { id: 'one', accountId: 'a', paymentStatus: 'upcoming', monthlyAmount: 100 },
    { id: 'two', accountId: 'a', paymentStatus: 'paid', monthlyAmount: 200 },
    { id: 'three', accountId: 'b', paymentStatus: 'overdue', monthlyAmount: 300 },
    { id: 'four', accountId: 'a', paymentStatus: null, monthlyAmount: 400 },
  ];
  const original = structuredClone(rows);
  const select = (accountId, status) =>
    rows.filter((row) => matchesItemFilters(row, { accountId, status })).map((row) => row.id);
  assert.deepEqual(select('', ''), ['one', 'two', 'three', 'four']);
  assert.deepEqual(select('a', 'paid'), ['two']);
  assert.deepEqual(select('', 'overdue'), ['three']);
  assert.deepEqual(select('a', 'none'), ['four']);
  assert.deepEqual(select('b', 'upcoming'), []);
  assert.deepEqual(rows, original);
});
