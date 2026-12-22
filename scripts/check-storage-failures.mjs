import assert from "node:assert/strict";
import {
  openSync,
  writeSync,
  closeSync,
  rmSync,
  chmodSync,
  existsSync,
} from "node:fs";
import { BudgetStore } from "./src/store.js";
import { createServer } from "./src/server.js";

assert.equal(
  process.getuid(),
  1000,
  "Exercise real filesystem permissions as the service user",
);
const filename = "/failure/budget.sqlite";
const months = ["2029-12", "2030-01", "2030-02"];
const seed = {
  people: [
    {
      id: "a",
      name: "Fiktiv A",
      income: 3000000,
      allocation: "auto",
      value: 0,
    },
    {
      id: "b",
      name: "Fiktiv B",
      income: 2000000,
      allocation: "auto",
      value: 0,
    },
  ],
  accounts: [
    { id: "a", name: "Privat A", ownerId: "a" },
    { id: "b", name: "Privat B", ownerId: "b" },
    { id: "shared", name: "Fælles", ownerId: null },
  ],
  categories: [{ id: "home", name: "Bolig" }],
  items: [
    {
      id: "rent",
      name: "Fiktiv fælles post",
      accountId: "shared",
      kind: "shared",
      personId: null,
      amount: 1000000,
      interval: 1,
      mode: "due",
      startMonth: "2029-12",
      paymentDay: 1,
      categoryId: "home",
    },
  ],
  payments: ["rent"],
};
let store = new BudgetStore(filename);
const capture = () => ({
  rows: store.db
    .prepare("SELECT * FROM months ORDER BY month")
    .all()
    .map((row) => ({ ...row })),
  views: months.map((month) => store.get(month)),
  ledgers: ["2029", "2030"].map((year) => store.ledger(year)),
});
for (const [i, month] of months.entries()) {
  const state = structuredClone(seed);
  state.people[0].income += i * 1234;
  let saved = store.save(month, state, store.get(month).revision);
  if (i !== 1) store.setClosed(month, true, saved.revision);
}
const before = capture();
const server = createServer(store);
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/api/months/2030-01`;
try {
  const current = await (await fetch(base)).json();
  current.state.people[0].income += 100;
  const filler = openSync("/failure/filler", "w");
  let full = false;
  try {
    const page = Buffer.alloc(4096, 0x55);
    for (;;) writeSync(filler, page);
  } catch (error) {
    assert.equal(error.code, "ENOSPC");
    full = true;
  } finally {
    closeSync(filler);
  }
  assert.ok(full, "The isolated tmpfs must actually be full");
  const response = await fetch(base, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Budget-Request": "1" },
    body: JSON.stringify({ state: current.state, revision: current.revision }),
  });
  assert.equal(response.status, 500);
  assert.match((await response.json()).error, /ikke gemt/);
  rmSync("/failure/filler");
  assert.deepEqual(
    capture(),
    before,
    "No saved row or accounting result may change after ENOSPC",
  );
  assert.equal(
    store.db.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
} finally {
  if (existsSync("/failure/filler")) rmSync("/failure/filler");
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  store.close();
}
// Reopen after freeing space, then test startup with real filesystem write denial.
store = new BudgetStore(filename);
assert.deepEqual(capture(), before);
store.close();
chmodSync(filename, 0o400);
chmodSync("/failure", 0o500);
try {
  assert.throws(
    () => new BudgetStore(filename),
    "A denied startup must fail instead of initializing a new database",
  );
} finally {
  chmodSync("/failure", 0o700);
  chmodSync(filename, 0o600);
}
store = new BudgetStore(filename);
try {
  assert.deepEqual(capture(), before);
  assert.equal(
    store.db.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  const state = store.get("2030-01").state;
  state.people[0].income += 100;
  assert.equal(
    store.save("2030-01", state, store.get("2030-01").revision).state.people[0]
      .income,
    state.people[0].income,
  );
  console.log(
    JSON.stringify({
      passed: true,
      serviceUid: process.getuid(),
      realEnospc: true,
      filesystemReadOnly: true,
      rowsAndAccountingPreserved: true,
      reopenedAndRetrySucceeded: true,
      integrity: "ok",
    }),
  );
} finally {
  store.close();
}
