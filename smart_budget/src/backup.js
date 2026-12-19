import { createHash, randomUUID } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  lstatSync,
  openSync,
  fsyncSync,
  closeSync,
  renameSync,
} from 'node:fs';
import path from 'node:path';
import { BudgetError, validMonth, validateBudget, paymentInfo } from './budget.js';

export const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
const columns = ['month', 'state', 'revision', 'closed', 'snapshot', 'updated_at'];
const recoveryName = /^before-restore-\d{13}-[a-f0-9-]{36}\.json$/;
const fail = (message) => {
  throw new BudgetError(message);
};
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
const rowsOf = (db) =>
  db
    .prepare('SELECT * FROM months ORDER BY month')
    .all()
    .map((row) => ({ ...row }));

function checkDatabase(db) {
  if (db.prepare('PRAGMA user_version').get().user_version !== 1)
    fail('Databaseversionen understøttes ikke af backupformatet.');
  const objects = db
    .prepare("SELECT name,type FROM sqlite_schema WHERE substr(name,1,7) != 'sqlite_'")
    .all();
  if (
    objects.length !== 1 ||
    objects[0].name !== 'months' ||
    objects[0].type !== 'table' ||
    JSON.stringify(
      db
        .prepare('PRAGMA table_info(months)')
        .all()
        .map((c) => c.name),
    ) !== JSON.stringify(columns)
  )
    fail('Databaseskemaet er ukendt. Backup eller gendannelse er afbrudt.');
  const checks = db.prepare('PRAGMA integrity_check').all();
  if (checks.length !== 1 || checks[0].integrity_check !== 'ok')
    fail('Databasens integritetskontrol fejlede. Ingen data er ændret.');
}

function validateSnapshot(snapshot, state, month) {
  if (
    !record(snapshot) ||
    snapshot.month !== month ||
    !['people', 'lines', 'accounts', 'errors', 'warnings'].every((key) =>
      Array.isArray(snapshot[key]),
    ) ||
    !['income', 'sharedExpenses', 'pool', 'sharedAccountNeed'].every((key) =>
      Number.isSafeInteger(snapshot[key]),
    ) ||
    ![...snapshot.errors, ...snapshot.warnings].every((value) => typeof value === 'string')
  )
    fail('Backupen indeholder et ugyldigt regnskabssnapshot.');
  validateBudget({ ...state, accounts: snapshot.accounts, items: snapshot.lines });
  if (
    snapshot.people.length !== state.people.length ||
    snapshot.accounts.length !== state.accounts.length ||
    snapshot.lines.length !== state.items.length
  )
    fail('Snapshot og månedsdata stemmer ikke overens.');
  for (const [actual, expected] of [
    [snapshot.accounts, state.accounts],
    [snapshot.lines, state.items],
  ])
    if (
      JSON.stringify(actual.map((row) => row.id).sort()) !==
      JSON.stringify(expected.map((row) => row.id).sort())
    )
      fail('Snapshot og månedsreferencer stemmer ikke overens.');
  const ids = new Set(state.people.map((p) => p.id));
  for (const person of snapshot.people) {
    if (
      !record(person) ||
      !ids.delete(person.id) ||
      typeof person.name !== 'string' ||
      !['income', 'ownShared', 'personal', 'before', 'after', 'transfer'].every((key) =>
        Number.isSafeInteger(person[key]),
      )
    )
      fail('Backupen indeholder en ugyldig person i regnskabet.');
  }
  for (const line of snapshot.lines)
    if (!Number.isSafeInteger(line.monthlyAmount)) fail('Ugyldigt regnskabsbeløb.');
  for (const account of snapshot.accounts)
    if (!Number.isSafeInteger(account.shared) || !Number.isSafeInteger(account.personal))
      fail('Ugyldigt kontobeløb i regnskabet.');
}

function validateRows(rows) {
  if (!Array.isArray(rows) || rows.length > 2400) fail('Ugyldigt antal måneder i backupen.');
  const seen = new Set();
  for (const row of rows) {
    if (!record(row) || Object.keys(row).sort().join() !== [...columns].sort().join())
      fail('Backupen indeholder ukendte eller manglende datafelter.');
    validMonth(row.month);
    if (seen.has(row.month)) fail('Backupen indeholder samme måned flere gange.');
    seen.add(row.month);
    if (
      !Number.isSafeInteger(row.revision) ||
      row.revision < 1 ||
      ![0, 1].includes(row.closed) ||
      typeof row.updated_at !== 'string' ||
      !Number.isFinite(Date.parse(row.updated_at)) ||
      typeof row.state !== 'string' ||
      (row.closed ? typeof row.snapshot !== 'string' : row.snapshot !== null)
    )
      fail('Backupen indeholder ugyldige månedsdata.');
    const state = validateBudget(JSON.parse(row.state));
    for (const id of state.payments)
      if (
        !paymentInfo(
          state.items.find((item) => item.id === id),
          row.month,
        ).dueDate
      )
        fail('Backupen indeholder en betaling uden betalingsmåned.');
    if (row.closed) validateSnapshot(JSON.parse(row.snapshot), state, row.month);
  }
}

export function encodeBackup(rows) {
  const payload = {
    format: 'ha-smart-budget',
    version: 1,
    databaseVersion: 1,
    createdAt: new Date().toISOString(),
    months: rows,
  };
  return { ...payload, checksum: hash(payload) };
}

export function decodeBackup(value) {
  try {
    if (
      !record(value) ||
      Object.keys(value).sort().join() !==
        ['format', 'version', 'databaseVersion', 'createdAt', 'months', 'checksum'].sort().join() ||
      value.format !== 'ha-smart-budget' ||
      value.version !== 1 ||
      value.databaseVersion !== 1
    )
      fail(
        'Ukendt backupformat eller version. Brug en backup fra en understøttet Smart Budget-version.',
      );
    const { checksum, ...payload } = value;
    if (typeof checksum !== 'string' || checksum !== hash(payload))
      fail('Backupens integritetskontrol fejlede. Filen er ændret eller beskadiget.');
    if (typeof payload.createdAt !== 'string' || !Number.isFinite(Date.parse(payload.createdAt)))
      fail('Ugyldig backupdato.');
    validateRows(payload.months);
    return payload.months.map((row) => Object.fromEntries(columns.map((key) => [key, row[key]])));
  } catch (error) {
    if (error instanceof BudgetError) throw error;
    fail('Backupfilen indeholder ugyldige data.');
  }
}

export class BudgetBackups {
  constructor(store, directory) {
    this.store = store;
    this.directory = directory;
  }
  capture() {
    checkDatabase(this.store.db);
    const rows = rowsOf(this.store.db);
    validateRows(rows);
    const backup = encodeBackup(rows);
    if (Buffer.byteLength(JSON.stringify(backup)) > MAX_BACKUP_BYTES)
      throw new BudgetError(
        'Backupen overstiger grænsen på 128 MiB. Ingen data er udeladt eller ændret.',
        413,
      );
    return backup;
  }
  export() {
    return this.store.transaction(() => this.capture());
  }
  info() {
    const backup = this.export();
    let files = [];
    try {
      if (this.directory) files = readdirSync(this.directory, { withFileTypes: true });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    return {
      revision: hash(backup.months),
      months: backup.months.length,
      recoveryBackup:
        (files ?? [])
          .filter((f) => f.isFile() && recoveryName.test(f.name))
          .map((f) => f.name)
          .sort()
          .at(-1) ?? null,
    };
  }
  restore(backup, revision) {
    const rows = decodeBackup(backup);
    if (!this.directory) throw new BudgetError('Sikkerhedskopimappen er ikke konfigureret.', 503);
    return this.store.transaction(() => {
      const current = this.capture();
      if (revision !== hash(current.months))
        throw new BudgetError(
          'Budgettet er ændret siden Backup blev åbnet. Genindlæs og prøv igen.',
          409,
        );
      mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      const recoveryBackup = `before-restore-${Date.now()}-${randomUUID()}.json`;
      const temporary = path.join(this.directory, `.${recoveryBackup}.tmp`);
      writeFileSync(temporary, JSON.stringify(current), {
        flag: 'wx',
        mode: 0o600,
        flush: true,
      });
      renameSync(temporary, path.join(this.directory, recoveryBackup));
      // Linux containers also flush the directory entry before committing the replacement.
      if (process.platform !== 'win32') {
        const directory = openSync(this.directory, 'r');
        try {
          fsyncSync(directory);
        } finally {
          closeSync(directory);
        }
        const parent = openSync(path.dirname(this.directory), 'r');
        try {
          fsyncSync(parent);
        } finally {
          closeSync(parent);
        }
      }
      // The safety copy is durable before the destructive statement. SQLite commits all rows or none.
      this.store.db.exec('DELETE FROM months');
      const insert = this.store.db.prepare(
        'INSERT INTO months(month,state,revision,closed,snapshot,updated_at) VALUES (?,?,?,?,?,?)',
      );
      for (const row of rows) insert.run(...columns.map((key) => row[key]));
      checkDatabase(this.store.db);
      if (
        hash(rowsOf(this.store.db)) !==
        hash([...rows].sort((a, b) => a.month.localeCompare(b.month)))
      )
        throw new Error('Restored rows differ from backup');
      return { months: rows.length, recoveryBackup };
    });
  }
  recovery(filename) {
    if (!this.directory || !recoveryName.test(filename))
      throw new BudgetError('Backupen findes ikke.', 404);
    const file = path.join(this.directory, filename);
    try {
      if (!lstatSync(file).isFile()) throw new Error('Not a regular file');
      return readFileSync(file);
    } catch {
      throw new BudgetError('Backupen kunne ikke læses.', 404);
    }
  }
}
