import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { BudgetStore } from "./src/store.js";
import * as budget from "./src/budget.js";

const directory = process.env.UPGRADE_DATA_DIR ?? "/data";
const store = new BudgetStore(`${directory}/budget.sqlite`);
const months = ["2029-12", "2030-01", "2030-02"];
const plain = (value) => JSON.parse(JSON.stringify(value));
const rows = () =>
  plain(store.db.prepare("SELECT * FROM months ORDER BY month").all());

// Old documents gain display defaults on read. Every original value must still match;
// only these explicitly known additions are accepted, never arbitrary new fields.
function compatible(actual, expected, month, location = "") {
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), location);
    assert.equal(actual.length, expected.length, location);
    expected.forEach((value, i) =>
      compatible(actual[i], value, month, `${location}[${i}]`),
    );
  } else if (expected !== null && typeof expected === "object") {
    assert.ok(actual !== null && typeof actual === "object", location);
    for (const [key, value] of Object.entries(expected))
      compatible(actual[key], value, month, `${location}.${key}`);
    for (const key of Object.keys(actual).filter(
      (key) => !Object.hasOwn(expected, key),
    )) {
      if (location === ".state" && ["categories", "payments"].includes(key))
        assert.deepEqual(actual[key], [], location);
      else if (/\.accounts\[\d+\]$/.test(location) && key === "icon")
        assert.equal(actual[key], "auto");
      else if (/\.(items|lines)\[\d+\]$/.test(location) && key === "paymentDay")
        assert.equal(actual[key], 1);
      else if (/\.(items|lines)\[\d+\]$/.test(location) && key === "categoryId")
        assert.equal(actual[key], null);
      else if (
        /\.lines\[\d+\]$/.test(location) &&
        ["dueDate", "paymentStatus"].includes(key)
      )
        assert.equal(actual[key], budget.paymentInfo(expected, month, [])[key]);
      else assert.fail(`Unexpected addition at ${location}.${key}`);
    }
  } else assert.deepEqual(actual, expected, location);
}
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
      if (index === 0) {
        next.people[0].allocation = "percent";
        next.people[0].value = 1000;
        next.people[1].allocation = "percent";
        next.people[1].value = 9000;
      }
      if (index === 1) {
        next.people[0].allocation = "fixed";
        next.people[0].value = 500000;
        next.categories[0].name = "Ny fiktiv kategoribetegnelse";
      }
      const saved = store.save(month, next, store.get(month).revision);
      if (index !== 1) store.setClosed(month, true, saved.revision);
    }
    const baseline = {
      version: JSON.parse(readFileSync("./package.json", "utf8")).version,
      schemaVersion: store.db.prepare("PRAGMA user_version").get().user_version,
      schema: store.db
        .prepare("SELECT name,type,sql FROM sqlite_schema ORDER BY name")
        .all(),
      rows: rows(),
      months: months.map((month) => store.get(month)),
      ledgers: ["2029", "2030"].map((year) => store.ledger(year)),
    };
    writeFileSync(
      `${directory}/upgrade-baseline.json`,
      JSON.stringify(baseline),
      {
        mode: 0o644,
      },
    );
    console.log(
      "Created historical open/closed months using the earlier release.",
    );
  } else {
    const baseline = JSON.parse(
      readFileSync(`${directory}/upgrade-baseline.json`, "utf8"),
    );
    assert.deepEqual(
      rows(),
      baseline.rows,
      "Upgrade must not rewrite any saved row or locked snapshot",
    );
    assert.equal(
      store.db.prepare("PRAGMA user_version").get().user_version,
      baseline.schemaVersion,
    );
    assert.deepEqual(
      plain(
        store.db
          .prepare("SELECT name,type,sql FROM sqlite_schema ORDER BY name")
          .all(),
      ),
      baseline.schema,
    );
    for (const original of baseline.months) {
      compatible(store.get(original.month), original, original.month);
      if (process.env.UPGRADE_HTTP_BASE === "") continue;
      const response = await fetch(
        `${process.env.UPGRADE_HTTP_BASE ?? "http://127.0.0.1:8099"}/api/months/${original.month}`,
      );
      assert.equal(response.status, 200);
      const actual = await response.json();
      // HTTP revisions include a server-generation suffix to reject stale tabs after restore/restart.
      actual.revision = actual.revision.split(".")[0];
      for (const [key, value] of Object.entries(original))
        compatible(actual[key], value, original.month, `.${key}`);
    }
    for (const ledger of baseline.ledgers) {
      assert.deepEqual(store.ledger(ledger.year), ledger);
      if (process.env.UPGRADE_HTTP_BASE !== "")
        assert.deepEqual(
          await (
            await fetch(
              `${process.env.UPGRADE_HTTP_BASE ?? "http://127.0.0.1:8099"}/api/ledger?year=${ledger.year}`,
            )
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
    assert.equal(
      store.db.prepare("PRAGMA integrity_check").get().integrity_check,
      "ok",
    );
    writeFileSync(
      `${directory}/upgrade-result.json`,
      JSON.stringify(
        {
          passed: true,
          phase: process.env.UPGRADE_CHECK_PHASE ?? "local-reopen",
          baselineVersion: baseline.version,
          months: baseline.rows.length,
          rowsIdentical: true,
          ledgersIdentical: true,
          databaseIntegrity: "ok",
          rowsSha256: createHash("sha256")
            .update(JSON.stringify(baseline.rows))
            .digest("hex"),
          ledgersSha256: createHash("sha256")
            .update(JSON.stringify(baseline.ledgers))
            .digest("hex"),
          closedMonths: baseline.rows.filter((row) => row.closed).length,
        },
        null,
        2,
      ),
    );
  }
} finally {
  store.close();
}
