import assert from "node:assert/strict";

const base = process.env.BACKUP_BASE ?? "http://127.0.0.1:8099";
const headers = {
  "X-Remote-User-Id": "admin",
  "X-Remote-User-Groups": "system-admin",
};
const get = async (route) => {
  const response = await fetch(base + route, { headers });
  assert.equal(response.status, 200, route);
  return response;
};
const downloaded = await get("/api/backup");
assert.match(downloaded.headers.get("content-disposition"), /^attachment;/);
const backup = JSON.parse(
  Buffer.from(await downloaded.arrayBuffer()).toString("utf8"),
);
const before = backup.months;
const info = await (await get("/api/backup/status")).json();
const restore = await fetch(base + "/api/backup/restore", {
  method: "POST",
  headers: {
    ...headers,
    "Content-Type": "application/json",
    "X-Budget-Request": "1",
  },
  body: JSON.stringify({ backup, revision: info.revision }),
});
assert.equal(restore.status, 200, await restore.clone().text());
const result = await restore.json();
assert.equal(result.months, before.length);
assert.deepEqual((await (await get("/api/backup")).json()).months, before);
assert.deepEqual(
  (await (await get("/api/backup/recovery/" + result.recoveryBackup)).json())
    .months,
  before,
);
console.log(
  "Container backup/restore and automatic safety copy preserve every raw row under the service user.",
);
