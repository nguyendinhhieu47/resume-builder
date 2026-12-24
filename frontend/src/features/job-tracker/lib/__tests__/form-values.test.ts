import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { JobApplication } from '@/contracts/job-tracker.contract';

import { changedFields, toFormValues, toNewApplication } from '../form-values.ts';

const app: JobApplication = {
  id: 'a',
  company: 'Shopee',
  position: 'Dev',
  status: 'applied',
  salaryRange: '35 tr',
  jobUrl: '',
  resumeId: 'cv-1',
  notes: null,
  contacts: [{ name: 'Hoa' }],
  createdAt: '',
  updatedAt: '',
};

describe('changedFields', () => {
  it('is empty when nothing was edited, whether empty was stored as null, "" or not at all', () => {
    assert.deepEqual(changedFields(app, toFormValues(app)), {});
    assert.deepEqual(changedFields(app, { ...toFormValues(app), company: ' Shopee ' }), {});
  });

  it('has only what was edited, with null for what was emptied', () => {
    const values = { ...toFormValues(app), company: 'VNG', salaryRange: ' ', resumeId: null, notes: 'Vòng 2' };
    assert.deepEqual(changedFields(app, values), {
      company: 'VNG',
      salaryRange: null,
      resumeId: null,
      notes: 'Vòng 2',
    });
  });
});

describe('toNewApplication', () => {
  const now = '2026-12-25T00:00:00.000Z';

  it('trims, and stores nothing for empty fields', () => {
    const created = toNewApplication({ ...toFormValues(null), company: ' VNG ', position: 'Dev ' }, now);
    assert.equal(created.company, 'VNG');
    assert.equal(created.position, 'Dev');
    assert.equal(created.status, 'saved');
    assert.equal(created.notes, null);
    assert.equal(created.resumeId, null);
  });

  it('dates the application unless it is only saved', () => {
    const values = toFormValues(null);
    assert.equal(toNewApplication(values, now).appliedAt, null);
    assert.equal(toNewApplication({ ...values, status: 'applied' }, now).appliedAt, now);
  });
});
