import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
const lock = JSON.parse(
  readFileSync(
    new URL("../smart_budget/build/toolchain.json", import.meta.url),
  ),
);
const arch = { x64: "amd64", arm64: "arm64" }[process.arch];
assert.ok(arch, "Unsupported build architecture");
const binary = path.join(
  process.env.DOCKER_CONFIG || path.join(homedir(), ".docker"),
  "cli-plugins",
  "docker-buildx",
);
assert.equal(
  createHash("sha256").update(readFileSync(binary)).digest("hex"),
  lock.buildxSha256[arch],
  "The installed Buildx must match the locked official release asset",
);
console.log(`Verified Buildx ${lock.buildx} for ${arch}.`);
