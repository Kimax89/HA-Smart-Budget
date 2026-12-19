import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { BudgetStore } from "./src/store.js";

const store = new BudgetStore("/data/budget.sqlite");
const months = ["2029-12", "2030-01", "2030-02"];
const plain = (value) => JSON.parse(JSON.stringify(value));
const rows = () =>
  plain(store.db.prepare("SELECT * FROM months ORDER BY month").all());
try {
  if (process.env.UPGRADE_PHASE === "seed") {
    const state = {
      people: [
        {
          id: "a",
          name: "Testperson A",
          income: 3000000,
          allocation: "auto",
          value: 0,
        },
        {
          id: "b",
          name: "Testperson B",
          income: 2000000,
          allocation: "auto",
          value: 0,
        },
      ],
      accounts: [
        {
          id: "private",
          name: "Privat testkonto",
          ownerId: "a",
          icon: "wallet",
        },
        {
          id: "shared",
          name: "Fælles testkonto",
          ownerId: null,
          icon: "house",
        },
      ],
      categories: [{ id: "housing", name: "Testkategori" }],
      items: [
        {
          id: "rent",
          name: "Fælles testpost",
          amount: 1000000,
          accountId: "shared",
          kind: "shared",
          personId: null,
          interval: 1,
          mode: "due",
          startMonth: "2029-12",
          paymentDay: 1,
          categoryId: "housing",
        },
        {
          id: "personal",
          name: "Personlig testpost",
          amount: 120001,
          accountId: "private",
          kind: "personal",
          personId: "a",
          interval: 12,
          mode: "monthly",
          startMonth: "2029-12",
          paymentDay: 31,
          categoryId: null,
        },
      ],
      payments: ["rent"],
    };
    for (let index = 0; index < months.length; index++) {
      const month = months[index];
      const next = structuredClone(state);
      next.people[0].income += index * 10000;
      next.items[0].amount += index * 1000;
      if (index === 1) next.payments = [];
      const saved = store.save(month, next, store.get(month).revision);
      if (index !== 1) store.setClosed(month, true, saved.revision);
    }
    const baseline = {
      rows: rows(),
      months: months.map((month) => store.get(month)),
      ledgers: ["2029", "2030"].map((year) => store.ledger(year)),
    };
    writeFileSync("/data/upgrade-baseline.json", JSON.stringify(baseline), {
      mode: 0o644,
    });
    console.log(
      "Created historical open/closed months using the earlier release.",
    );
  } else {
    const baseline = JSON.parse(
      readFileSync("/data/upgrade-baseline.json", "utf8"),
    );
    assert.deepEqual(
      rows(),
      baseline.rows,
      "Upgrade must not rewrite any saved row or locked snapshot",
    );
    for (const original of baseline.months) {
      assert.deepEqual(
        store.get(original.month),
        original,
        `Stored month ${original.month}`,
      );
      const response = await fetch(
        `http://127.0.0.1:8099/api/months/${original.month}`,
      );
      assert.equal(response.status, 200);
      const actual = await response.json();
      // HTTP revisions include a server-generation suffix to reject stale tabs after restore/restart.
      actual.revision = actual.revision.split(".")[0];
      for (const [key, value] of Object.entries(original))
        assert.deepEqual(actual[key], value, `${original.month}: ${key}`);
    }
    for (const ledger of baseline.ledgers) {
      assert.deepEqual(store.ledger(ledger.year), ledger);
      assert.deepEqual(
        await (
          await fetch(`http://127.0.0.1:8099/api/ledger?year=${ledger.year}`)
        ).json(),
        ledger,
      );
    }
    assert.deepEqual(
      rows(),
      baseline.rows,
      "Reads must leave historical records unchanged",
    );
    console.log(
      "Preserved all rows, revisions, historical income, items, accounts, categories, payments, locked snapshots and accounting results.",
    );
  }
} finally {
  store.close();
}
