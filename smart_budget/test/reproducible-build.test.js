import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../scripts/compare-oci-builds.mjs', import.meta.url));
function fixture(root, content = 'same layer', extra = {}) {
  mkdirSync(path.join(root, 'blobs/sha256'), { recursive: true });
  const blob = (bytes) => {
    const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
    writeFileSync(path.join(root, 'blobs/sha256', digest.slice(7)), bytes);
    return { digest, size: bytes.length };
  };
  const config = blob(
    Buffer.from(JSON.stringify({ os: 'linux', architecture: 'amd64', ...extra })),
  );
  const layer = blob(gzipSync(content));
  const manifest = blob(Buffer.from(JSON.stringify({ schemaVersion: 2, config, layers: [layer] })));
  writeFileSync(
    path.join(root, 'index.json'),
    JSON.stringify({ schemaVersion: 2, manifests: [manifest] }),
  );
}
test('OCI comparison verifies matching images and rejects changed layers, metadata and wrong platforms', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'budget-oci-test-'));
  t.after(() => {
    assert.ok(path.resolve(root).startsWith(path.resolve(tmpdir()) + path.sep));
    rmSync(root, { recursive: true, force: true });
  });
  fixture(path.join(root, 'first'));
  for (const [name, content, metadata, expected] of [
    ['same', 'same layer', {}, 0],
    ['changed-layer', 'different layer', {}, 1],
    ['changed-config', 'same layer', { created: 'different metadata' }, 1],
    ['wrong-platform', 'same layer', { architecture: 'arm64' }, 1],
  ]) {
    fixture(path.join(root, name), content, metadata);
    const result = spawnSync(
      process.execPath,
      [
        script,
        path.join(root, 'first'),
        path.join(root, name),
        path.join(root, 'result.json'),
        'amd64',
      ],
      { encoding: 'utf8' },
    );
    assert.equal(result.status, expected, result.stderr);
  }
});
