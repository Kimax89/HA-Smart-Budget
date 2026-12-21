import { writeFileSync, writeSync } from 'node:fs';
import { BudgetStore } from '../src/store.js';
import { captureStorage, largeDraft } from './storage-fixture.js';

const [filename, evidence, phase] = process.argv.slice(2);
const store = new BudgetStore(filename);
store.db.exec('PRAGMA cache_size=1; PRAGMA cache_spill=ON; PRAGMA wal_autocheckpoint=0;');
function pause() {
  writeSync(1, 'READY\n');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
}
if (phase === 'before-commit') {
  const exec = store.db.exec.bind(store.db);
  store.db.exec = (sql) => {
    if (sql === 'COMMIT') pause();
    return exec(sql);
  };
}
store.save('2030-03', largeDraft(store), store.get('2030-03').revision);
writeFileSync(evidence, JSON.stringify(captureStorage(store)));
pause();
