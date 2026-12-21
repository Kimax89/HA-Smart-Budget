import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBuildInputs } from '../../scripts/check-build-inputs.mjs';

const files = () =>
  new Map([
    [
      '.github/workflows/test.yaml',
      `steps:\n  - uses: actions/checkout@${'a'.repeat(40)} # v7\n    node-version: '24.24.0'`,
    ],
    ...['smart_budget/Dockerfile', 'smart_budget/Dockerfile.standalone'].map((name) => [
      name,
      `# syntax=docker/dockerfile:1@sha256:${'b'.repeat(64)}\nFROM node:24.24.0-alpine3.25@sha256:${'c'.repeat(64)}\nARG SOURCE_DATE_EPOCH=0\nRUN --network=none --mount=type=bind,source=build/apk,target=/locked-apks,readonly echo test`,
    ]),
  ]);

test('build policy accepts full action SHAs and aligned base digests', () => {
  assert.doesNotThrow(() => checkBuildInputs(files()));
});

test('build policy rejects mutable action refs, Node ranges and Docker tags', () => {
  for (const [file, before, after] of [
    ['.github/workflows/test.yaml', 'a'.repeat(40), 'v7'],
    ['.github/workflows/test.yaml', '24.24.0', '24'],
    ['smart_budget/Dockerfile', `@sha256:${'c'.repeat(64)}`, ''],
  ]) {
    const input = files();
    input.set(file, input.get(file).replace(before, after));
    assert.throws(() => checkBuildInputs(input));
  }
});

test('build policy rejects drift between HA and standalone base digests', () => {
  const input = files();
  const file = 'smart_budget/Dockerfile.standalone';
  input.set(file, input.get(file).replace('c'.repeat(64), 'd'.repeat(64)));
  assert.throws(() => checkBuildInputs(input), /aligned/);
});
