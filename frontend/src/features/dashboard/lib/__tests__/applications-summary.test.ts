import assert from 'node:assert/strict';
import test from 'node:test';

import type { JobApplication } from '../../../../contracts/job-tracker.contract.ts';
import { SEED_APPLICATIONS } from '../../../../lib/workspace/seed-data.ts';
import { summarizeApplications } from '../applications-summary.ts';

const app = (status: JobApplication['status']) => ({ ...SEED_APPLICATIONS[0], id: `own-${status}`, status });

test('counts interviews, offers and the total', () => {
  const items = [app('interviewing'), app('offer'), app('offer'), app('saved'), app('rejected')];
  assert.deepEqual(summarizeApplications(items), { total: 5, interviewing: 1, offers: 2 });
});

test('no applications: no summary', () => {
  assert.equal(summarizeApplications([]), null);
});

test('the examples a guest starts with are not applications of theirs', () => {
  assert.equal(summarizeApplications(SEED_APPLICATIONS), null);
  assert.deepEqual(summarizeApplications([...SEED_APPLICATIONS, app('saved')]), {
    total: 1,
    interviewing: 0,
    offers: 0,
  });
});

test('an example turned into a real application counts', () => {
  const own = { ...SEED_APPLICATIONS[0], company: 'Shopee' };
  assert.deepEqual(summarizeApplications([own]), { total: 1, interviewing: 1, offers: 0 });
});
