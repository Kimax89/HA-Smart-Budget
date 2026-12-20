import assert from "node:assert/strict";

const base = process.env.HISTORY_BASE ?? "http://127.0.0.1:8099";
const headers = {
  "X-Remote-User-Id": "admin",
  "X-Remote-User-Groups": "system-admin",
};
const get = async (route) => {
  const response = await fetch(base + route, { headers });
  assert.equal(response.status, 200, route);
  return response;
};
const before = (await (await get("/api/backup")).json()).months;
const index = await (await get("/api/history")).json();
assert.deepEqual(
  index.months,
  before.map((row) => row.month),
);
const selected = index.months.slice(0, 12);
const history = await (
  await get("/api/history?months=" + selected.join(","))
).json();
assert.deepEqual(
  history.months.map((row) => row.month),
  selected,
);
assert.ok(history.months.every((row) => row.saved));
assert.match(
  await (await get("/vendor/chartjs/chart.umd.min.js")).text(),
  /Chart.js v4.6.3/,
);
for (const route of ["/history-view.js", "/history-data.js"])
  assert.match((await get(route)).headers.get("content-type"), /javascript/);
assert.deepEqual((await (await get("/api/backup")).json()).months, before);
console.log(
  "History API and local Chart.js assets work in container; all saved rows remain identical.",
);
