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

/** What the job tracker does to an example that is moved or edited. */
const change = (patch: Partial<JobApplication>): JobApplication => ({
  ...SEED_APPLICATIONS[0],
  ...patch,
  updatedAt: new Date(Date.parse(SEED_APPLICATIONS[0].updatedAt) + 60_000).toISOString(),
});

test('an example the person has moved or edited is theirs', () => {
  assert.deepEqual(summarizeApplications([change({ status: 'offer' })]), { total: 1, interviewing: 0, offers: 1 });
  assert.equal(summarizeApplications([change({ notes: 'My own note' })])?.total, 1);
  assert.equal(summarizeApplications([change({ company: 'Shopee' })])?.total, 1);
});

test('an example stored on an earlier day is still an example', () => {
  const daysAgo = (time: string) => new Date(Date.parse(time) - 9 * 86_400_000).toISOString();
  const old = SEED_APPLICATIONS.map((item) => ({
    ...item,
    createdAt: daysAgo(item.createdAt),
    updatedAt: daysAgo(item.updatedAt),
  }));
  assert.equal(summarizeApplications(old), null);
});
