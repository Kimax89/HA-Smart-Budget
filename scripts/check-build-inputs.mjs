import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export function checkBuildInputs(files) {
  for (const [file, text] of files) {
    if (/\.ya?ml$/.test(file)) {
      for (const match of text.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) {
        assert.match(
          match[1],
          /^[\w.-]+\/[\w./-]+@[a-f0-9]{40}$/,
          `${file}: pin action to a full commit SHA`,
        );
      }
      for (const match of text.matchAll(
        /^\s*node-version:\s*["']?([^\s"']+)/gm,
      ))
        assert.match(
          match[1],
          /^\d+\.\d+\.\d+$/,
          `${file}: pin the CI Node version`,
        );
    }
  }
  const bases = [];
  for (const file of [
    "smart_budget/Dockerfile",
    "smart_budget/Dockerfile.standalone",
  ]) {
    assert.ok(files.has(file), `${file}: missing Dockerfile`);
    const images = [...files.get(file).matchAll(/^FROM\s+(\S+)/gm)].map(
      (match) => match[1],
    );
    assert.equal(
      images.length,
      1,
      `${file}: only the locked runtime base is required`,
    );
    for (const image of images)
      assert.match(
        image,
        /^node:[^@\s]+@sha256:[a-f0-9]{64}$/,
        `${file}: pin official multi-architecture base images by digest`,
      );
    bases.push(images);
    assert.match(
      files.get(file),
      /^# syntax=docker\/dockerfile:[^@\s]+@sha256:[a-f0-9]{64}$/m,
      "Pin the Dockerfile frontend",
    );
    assert.match(files.get(file), /^ARG SOURCE_DATE_EPOCH=0$/m);
    assert.match(
      files.get(file),
      /RUN --network=none --mount=type=bind,source=build\/apk/,
    );
    assert.doesNotMatch(
      files.get(file),
      /apk upgrade|abuild|git fetch|allow-untrusted/,
    );
  }
  assert.deepEqual(
    bases[0],
    bases[1],
    "Keep HA and standalone base images aligned",
  );
}

export function checkToolchain(lock, files) {
  assert.match(lock.buildx, /^v\d+\.\d+\.\d+$/);
  assert.match(
    lock.buildkit,
    /^moby\/buildkit:v\d+\.\d+\.\d+@sha256:[a-f0-9]{64}$/,
  );
  assert.match(
    lock.frontend,
    /^docker\/dockerfile:[^@\s]+@sha256:[a-f0-9]{64}$/,
  );
  assert.equal(lock.sourceDateEpoch, 0);
  assert.deepEqual(Object.keys(lock.buildxSha256).sort(), ["amd64", "arm64"]);
  for (const hash of Object.values(lock.buildxSha256))
    assert.match(hash, /^[a-f0-9]{64}$/);
  for (const [file, text] of files) {
    if (file.startsWith("smart_budget/Dockerfile"))
      assert.ok(
        text.startsWith(`# syntax=${lock.frontend}\n`),
        `${file}: frontend must match toolchain lock`,
      );
    if (/\.ya?ml$/.test(file)) {
      for (const block of text
        .split(/(?=^\s*- uses:)/m)
        .filter((s) => s.includes("- uses: docker/setup-buildx-action@"))) {
        assert.ok(
          block.includes(`version: ${lock.buildx}`),
          `${file}: Buildx version must match toolchain lock`,
        );
        assert.ok(
          block.includes(`driver-opts: image=${lock.buildkit}`),
          `${file}: BuildKit must match toolchain lock`,
        );
      }
    }
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const names = readdirSync(path.join(root, ".github/workflows"))
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => `.github/workflows/${name}`);
  names.push("smart_budget/Dockerfile", "smart_budget/Dockerfile.standalone");
  const files = new Map(
    names.map((name) => [
      name,
      readFileSync(path.join(root, name), "utf8").replace(/\r\n/g, "\n"),
    ]),
  );
  checkBuildInputs(files);
  checkToolchain(
    JSON.parse(
      readFileSync(
        path.join(root, "smart_budget/build/toolchain.json"),
        "utf8",
      ),
    ),
    files,
  );
  console.log(
    "Build references are immutable; HA and standalone bases are aligned.",
  );
}
