import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { JobStatusSchema } from '../../contracts/job-tracker.contract.ts';
import { STATUS_ROLES, atsScoreStatus, jobStageStatus, statusAccentVar } from '../status-role.ts';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

test('atsScoreStatus bands a score at 85 and 65', () => {
  for (const score of [100, 85]) assert.equal(atsScoreStatus(score), 'success', `${score}`);
  for (const score of [84, 65]) assert.equal(atsScoreStatus(score), 'warning', `${score}`);
  for (const score of [64, 0]) assert.equal(atsScoreStatus(score), 'attention', `${score}`);
});

test('atsScoreStatus treats a missing score as not scored', () => {
  for (const score of [null, undefined, Number.NaN]) {
    assert.equal(atsScoreStatus(score), 'neutral', `${score}`);
  }
});

test('jobStageStatus gives each job stage its own role', () => {
  const expected = {
    saved: 'neutral',
    applied: 'info',
    interviewing: 'progress',
    offer: 'success',
    rejected: 'closed',
  };
  const roles = JobStatusSchema.options.map((stage) => {
    const role = jobStageStatus(stage);
    assert.ok(STATUS_ROLES.includes(role), `${stage} -> ${role}`);
    assert.equal(role, expected[stage], stage);
    return role;
  });
  assert.equal(new Set(roles).size, 5);
});

test('statusAccentVar names the accent token of a role', () => {
  assert.equal(statusAccentVar('warning'), 'var(--md-sys-color-status-warning)');
});

test('status.css maps every role to its own four tokens', () => {
  const css = readFileSync(join(SRC, 'styles/status.css'), 'utf8');
  for (const role of STATUS_ROLES) {
    const block = css.match(new RegExp(`\\[data-status='${role}'\\]\\s*\\{([^}]*)\\}`))?.[1];
    assert.ok(block, `no block for ${role}`);
    for (const [name, token] of [
      ['--status-container', `status-${role}-container`],
      ['--on-status-container', `on-status-${role}-container`],
      ['--status-accent', `status-${role}`],
      ['--on-status-accent', `on-status-${role}`],
    ]) {
      assert.ok(block.includes(`${name}: var(--md-sys-color-${token});`), `${role} ${name}`);
    }
  }
});

test('no source file uses --p-status-gap', () => {
  const offenders = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
    (file) =>
      ['.css', '.ts', '.tsx'].includes(extname(file)) &&
      !/(^|[\\/])__tests__[\\/]/.test(file) &&
      readFileSync(join(SRC, file), 'utf8').includes('--p-status-gap'),
  );
  assert.deepEqual(offenders, []);
});
