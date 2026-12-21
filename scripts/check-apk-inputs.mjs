import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export function checkApkInputs(
  root = fileURLToPath(new URL("../smart_budget/build/apk/", import.meta.url)),
) {
  const lock = JSON.parse(readFileSync(path.join(root, "lock.json"), "utf8"));
  assert.equal(lock.format, 1);
  assert.deepEqual(Object.keys(lock.packages).sort(), ["amd64", "arm64"]);
  for (const [arch, packages] of Object.entries(lock.packages)) {
    const names = new Set();
    for (const pkg of packages) {
      assert.match(pkg.file, /^[a-zA-Z0-9+_.-]+\.apk$/);
      assert.equal(pkg.file, `${pkg.name}-${pkg.version}.apk`);
      assert.ok(!names.has(pkg.file), "Duplicate package");
      names.add(pkg.file);
      const alpineArch = arch === "amd64" ? "x86_64" : "aarch64";
      assert.equal(pkg.source, `${lock.source}/${alpineArch}/${pkg.file}`);
      assert.equal(
        lock.source,
        "https://dl-cdn.alpinelinux.org/alpine/v3.25/main",
      );
      assert.equal(
        createHash("sha256")
          .update(readFileSync(path.join(root, arch, pkg.file)))
          .digest("hex"),
        pkg.sha256,
        pkg.file,
      );
    }
    assert.deepEqual(
      readdirSync(path.join(root, arch)).sort(),
      [...names, "SHA256SUMS"].sort(),
      "No untracked packages in the build input",
    );
    assert.equal(
      readFileSync(path.join(root, arch, "SHA256SUMS"), "utf8"),
      packages.map((p) => `${p.sha256}  ${p.file}\n`).join(""),
    );
    for (const name of ["busybox", "busybox-binsh", "ssl_client"])
      assert.equal(
        packages.find((pkg) => pkg.name === name)?.version,
        "1.38.0-r13",
        "Preserve the vendor security fix",
      );
    assert.ok(packages.some((pkg) => pkg.name === "su-exec"));
  }
  return lock;
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  checkApkInputs();
  console.log(
    "All archived official APK inputs match their lock and checksums.",
  );
}
