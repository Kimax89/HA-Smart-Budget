import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const verifier = readFileSync(path.join(root, 'scripts/verify-upgrade-data.mjs'));
for (const [revision, version] of [
  ['d423bd71462d7cbec3ef8d2aad1798cea5085b02', '0.1.0'],
  ['999736b212ca11046b069cbf182c61ea88d6d46e', '0.2.0'],
  ['ef0810bb5b815d0f4e46adf797879832c78c598b', '0.2.2'],
])
  test(`actual ${version} code creates historical data that current code reads without rewriting`, (t) => {
    const directory = mkdtempSync(path.join(tmpdir(), 'budget-legacy-code-'));
    t.after(() => {
      assert.equal(path.dirname(directory), path.resolve(tmpdir()));
      assert.match(path.basename(directory), /^budget-legacy-code-/);
      rmSync(directory, { recursive: true, force: true });
    });
    const tar = path.join(directory, 'source.tar');
    writeFileSync(
      tar,
      execFileSync('git', ['archive', revision, 'smart_budget'], { cwd: root, maxBuffer: 20e6 }),
    );
    execFileSync('tar', ['-xf', tar, '-C', directory]);
    const data = path.join(directory, 'data');
    mkdirSync(data);
    execFileSync(process.execPath, ['--input-type=module'], {
      cwd: path.join(directory, 'smart_budget'),
      input: verifier,
      env: { ...process.env, UPGRADE_DATA_DIR: data, UPGRADE_PHASE: 'seed' },
      encoding: 'utf8',
    });
    const baseline = JSON.parse(readFileSync(path.join(data, 'upgrade-baseline.json')));
    assert.equal(baseline.version, version);
    const state = JSON.parse(baseline.rows[0].state);
    if (version === '0.1.0') {
      assert.equal(state.categories, undefined);
      assert.equal(state.payments, undefined);
    } else {
      assert.equal(state.categories[0].name, 'Testkategori');
      assert.deepEqual(state.payments, ['rent']);
    }
    for (let reopen = 0; reopen < 2; reopen++)
      execFileSync(process.execPath, ['--input-type=module'], {
        cwd: path.join(root, 'smart_budget'),
        input: verifier,
        env: {
          ...process.env,
          UPGRADE_DATA_DIR: data,
          UPGRADE_PHASE: 'verify',
          UPGRADE_HTTP_BASE: '',
        },
        encoding: 'utf8',
      });
    assert.equal(JSON.parse(readFileSync(path.join(data, 'upgrade-result.json'))).passed, true);
  });
