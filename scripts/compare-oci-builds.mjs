import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const [first, second, result, arch] = process.argv.slice(2);
const read = (root) => {
  const index = readFileSync(path.join(root, "index.json"));
  const parsed = JSON.parse(index);
  assert.equal(
    parsed.manifests.length,
    1,
    "Compare one platform image without time-dependent attestations",
  );
  const blobs = readdirSync(path.join(root, "blobs/sha256")).sort();
  for (const digest of blobs) {
    assert.equal(
      createHash("sha256")
        .update(readFileSync(path.join(root, "blobs/sha256", digest)))
        .digest("hex"),
      digest,
      "Invalid OCI blob",
    );
  }
  const blob = (digest) => {
    assert.match(digest, /^sha256:[a-f0-9]{64}$/);
    assert.ok(
      blobs.includes(digest.slice(7)),
      "Referenced OCI blob is missing",
    );
    return JSON.parse(
      readFileSync(path.join(root, "blobs/sha256", digest.slice(7))),
    );
  };
  const manifest = blob(parsed.manifests[0].digest);
  const config = blob(manifest.config.digest);
  assert.equal(config.os, "linux");
  assert.equal(config.architecture, arch);
  assert.ok(manifest.layers.length > 0);
  for (const layer of manifest.layers)
    assert.ok(blobs.includes(layer.digest.slice(7)));
  return {
    index: index.toString(),
    blobs,
    manifest: parsed.manifests[0].digest,
  };
};
const a = read(first),
  b = read(second);
assert.deepEqual(
  a,
  b,
  "Independent cold builds must produce identical OCI index, manifest, config and compressed layer blobs",
);
const evidence = {
  passed: true,
  architecture: arch,
  sourceDateEpoch: 0,
  manifest: a.manifest,
  blobs: a.blobs,
  indexSha256: createHash("sha256").update(a.index).digest("hex"),
};
writeFileSync(result, JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify(evidence));
