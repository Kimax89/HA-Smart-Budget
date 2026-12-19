import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFindings } from '../../scripts/check-container-findings.mjs';

test('container policy blocks all high/critical findings including unfixed and rejects stale exceptions', () => {
  const report = {
    matches: [
      {
        vulnerability: { id: 'TEST-1', severity: 'High', fix: { state: 'not-fixed' } },
        artifact: { name: 'test-package', version: '1' },
      },
    ],
  };
  const check = (entries, image = 'Dockerfile', arch = 'amd64') =>
    evaluateFindings(report, entries, image, arch, '2030-01-01');
  assert.equal(check([]).blocked.length, 1);
  const exception = {
    id: 'TEST-1',
    package: 'test-package',
    version: '1',
    dockerfile: 'Dockerfile',
    arch: 'amd64',
    reason: 'Synthetic unit test',
    approvedBy: 'Test reviewer',
    tracking: 'https://example.invalid/test',
    expires: '2030-01-02',
  };
  assert.equal(check([exception]).accepted.length, 1);
  assert.equal(check([exception], 'Dockerfile.standalone').blocked.length, 1);
  assert.equal(check([exception], 'Dockerfile', 'arm64').blocked.length, 1);
  for (const change of [
    { expires: '2029-12-31' },
    { expires: '2031-01-01' },
    { reason: '' },
    { approvedBy: '' },
    { arch: '*' },
    { expires: '2030-02-31' },
  ])
    assert.throws(() => check([{ ...exception, ...change }]));
  assert.throws(() => evaluateFindings({}, [], 'Dockerfile', 'amd64'));
  assert.throws(() => evaluateFindings({ matches: [{}] }, [], 'Dockerfile', 'amd64'));
  assert.equal(evaluateFindings({ matches: [] }, [], 'Dockerfile', 'amd64').blocked.length, 0);
});
