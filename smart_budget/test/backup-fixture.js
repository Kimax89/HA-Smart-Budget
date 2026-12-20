import { fixture } from './fixtures.js';
import { calculate } from '../src/budget.js';

export const backupMonths = [
  '2028-12',
  '2029-12',
  '2030-01',
  '2030-03',
  '2030-06',
  '2030-12',
  '2031-02',
  '2031-04',
];
export const rawRows = (store) =>
  store.db
    .prepare('SELECT * FROM months ORDER BY month')
    .all()
    .map((row) => ({ ...row }));
export function seedBackupFixture(store) {
  for (const [index, month] of backupMonths.entries()) {
    const state = fixture();
    state.people[0].name = 'Fiktiv Ægir';
    state.people[1].name = 'Fiktiv Øline';
    state.people[0].income += index * 12345;
    state.people[1].income += index * 6789;
    state.accounts[0].icon = 'wallet';
    state.categories = [
      { id: 'home', name: 'Bolig & el' },
      { id: 'private', name: 'Personligt' },
    ];
    state.items = [1, 2, 6, 12].flatMap((interval, n) =>
      ['monthly', 'due'].map((mode, m) => ({
        ...state.items[n],
        id: `i${n}-${m}`,
        name: `Fiktiv regning ${interval} · ${mode} æøå`,
        amount: 123456 + n * 50001 + m,
        interval,
        mode,
        startMonth: '2028-12',
        paymentDay: 31,
        categoryId: n === 3 ? 'private' : 'home',
      })),
    );
    state.payments = ['i0-0'];
    if (index === 1) {
      state.people[0].allocation = 'percent';
      state.people[0].value = 1000;
      state.people[1].allocation = 'percent';
      state.people[1].value = 9000;
    }
    if (index === 3) {
      state.people[0].allocation = 'fixed';
      state.people[0].value = 500000;
    }
    if (index === 6) {
      state.people[0].allocation = 'percent';
      state.people[0].value = 1000;
      state.people[1].allocation = 'percent';
      state.people[1].value = 1000;
    }
    if (index === 7) {
      state.people = [];
      state.accounts = [];
      state.items = [];
      state.categories = [];
      state.payments = [];
    }
    let saved = store.save(month, state, store.get(month).revision);
    if (index < 3 || index === 4 || index === 5)
      saved = store.setClosed(month, true, saved.revision);
    if (index === 5) store.setClosed(month, false, saved.revision);
  }
  // Historical documents can lack later display fields. Preserve their original JSON bytes.
  const legacy = fixture();
  const snapshot = calculate(legacy, '2028-12');
  for (const line of snapshot.lines)
    for (const key of ['paymentDay', 'categoryId', 'dueDate', 'paymentStatus']) delete line[key];
  store.db
    .prepare('UPDATE months SET state=?,snapshot=? WHERE month=?')
    .run(
      JSON.stringify({ ...legacy, legacyMetadata: { note: 'Fiktiv historik bevares' } }, null, 2),
      JSON.stringify({ ...snapshot, legacySnapshot: true }, null, 2),
      '2028-12',
    );
}
