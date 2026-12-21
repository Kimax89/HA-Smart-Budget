import assert from 'node:assert/strict';
import { rawRows, backupMonths } from './backup-fixture.js';

export const captureStorage = (store) => ({
  schemaVersion: store.db.prepare('PRAGMA user_version').get().user_version,
  schema: store.db
    .prepare('SELECT name,type,sql FROM sqlite_schema ORDER BY name')
    .all()
    .map((row) => ({ ...row })),
  rows: rawRows(store),
  views: backupMonths.map((month) => store.get(month)),
  ledgers: ['2028', '2029', '2030', '2031'].map((year) => store.ledger(year)),
});
export function assertStorage(store, expected) {
  assert.deepEqual(captureStorage(store), expected);
  assert.equal(store.db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
}
export function largeDraft(store, month = '2030-03') {
  const state = store.get(month).state;
  const template = state.items[0];
  state.items = Array.from({ length: 2000 }, (_, i) => ({
    ...template,
    id: `stress-${i}`,
    name: `Fiktiv post ${i} ` + 'x'.repeat(90),
    amount: i + 1,
  }));
  state.payments = [];
  return state;
}
