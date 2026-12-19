import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
import { BudgetStore } from "../smart_budget/src/store.js";
import { createServer } from "../smart_budget/src/server.js";
import {
  seedBackupFixture,
  rawRows,
  backupMonths,
} from "../smart_budget/test/backup-fixture.js";

// Every database is freshly created under ignored outputs/. Never open an existing user database.
mkdirSync("outputs/backup-integrity", { recursive: true });
const directory = mkdtempSync(path.resolve("outputs/backup-integrity/run-"));
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const store = new BudgetStore(path.join(directory, "budget.sqlite"));
seedBackupFixture(store);
const snapshot = () => ({
  rows: rawRows(store),
  months: backupMonths.map((m) => store.get(m)),
  inherited: store.get("2030-02"),
  ledgers: ["2028", "2029", "2030", "2031"].map((y) => store.ledger(y)),
});
const before = snapshot();
const server = createServer(store);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
try {
  const response = await fetch(base + "/api/backup");
  assert.equal(response.status, 200);
  const file = path.join(directory, "complete-backup.json");
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  const backup = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(
    backup.months,
    before.rows,
    "Downloaded file contains every raw field",
  );
  // Change only this synthetic database so restore proves actual replacement.
  store.save(
    "2035-01",
    { people: [], accounts: [], items: [] },
    store.get("2035-01").revision,
  );
  const preRestore = rawRows(store);
  const info = await (await fetch(base + "/api/backup/status")).json();
  const restored = await fetch(base + "/api/backup/restore", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Budget-Request": "1" },
    body: JSON.stringify({ backup, revision: info.revision }),
  });
  assert.equal(restored.status, 200);
  const result = await restored.json();
  const after = snapshot();
  assert.deepEqual(after, before);
  const recovery = await (
    await fetch(base + "/api/backup/recovery/" + result.recoveryBackup)
  ).json();
  assert.deepEqual(recovery.months, preRestore);
  const reopened = new BudgetStore(path.join(directory, "budget.sqlite"));
  try {
    assert.deepEqual(rawRows(reopened), before.rows);
  } finally {
    reopened.close();
  }
  const stateTotals = before.rows.reduce(
    (counts, row) => {
      const state = JSON.parse(row.state);
      for (const key of [
        "people",
        "accounts",
        "items",
        "categories",
        "payments",
      ])
        counts[key] += state[key]?.length ?? 0;
      counts.closed += row.closed;
      return counts;
    },
    { people: 0, accounts: 0, items: 0, categories: 0, payments: 0, closed: 0 },
  );
  const evidence = {
    passed: true,
    createdAt: new Date().toISOString(),
    node: process.version,
    months: before.rows.length,
    counts: stateTotals,
    rawRowsBefore: hash(before.rows),
    rawRowsInFile: hash(backup.months),
    rawRowsAfter: hash(after.rows),
    allViewsBefore: hash(before),
    allViewsAfter: hash(after),
    safetyCopyIdentical: true,
    reopenedIdentical: true,
    databaseIntegrity: store.db.prepare("PRAGMA integrity_check").get()
      .integrity_check,
  };
  writeFileSync(
    path.join(directory, "integrity-results.json"),
    JSON.stringify(evidence, null, 2),
  );
  console.log(JSON.stringify({ directory, ...evidence }, null, 2));
} finally {
  await new Promise((r) => server.close(r));
  store.close();
}
