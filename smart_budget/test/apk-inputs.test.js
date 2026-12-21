import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkApkInputs } from '../../scripts/check-apk-inputs.mjs';

const source = fileURLToPath(new URL('../build/apk/', import.meta.url));
test('all archived packages for both architectures retain their exact locked bytes and security fixes', () => {
  const lock = checkApkInputs();
  assert.equal(lock.packages.amd64.length, 20);
  assert.equal(lock.packages.arm64.length, 20);
});

test('a modified or missing archived package fails closed', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'budget-apk-test-'));
  t.after(() => {
    assert.ok(path.resolve(root).startsWith(path.resolve(tmpdir()) + path.sep));
    rmSync(root, { recursive: true, force: true });
  });
  cpSync(source, root, { recursive: true });
  const lock = checkApkInputs(root);
  const file = path.join(root, 'amd64', lock.packages.amd64[0].file);
  writeFileSync(file, 'changed test fixture');
  assert.throws(() => checkApkInputs(root));
  rmSync(file);
  assert.throws(() => checkApkInputs(root));
});
