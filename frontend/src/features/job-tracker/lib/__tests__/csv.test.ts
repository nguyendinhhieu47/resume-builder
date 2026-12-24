import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { JobApplication } from '@/contracts/job-tracker.contract';

import { applicationsToCsv, parseApplicationsCsv } from '../csv.ts';

const HEADER = 'Company,Position,Status,SalaryRange,JobURL,Notes';

const application = (extra: Partial<JobApplication>): JobApplication => ({
  id: 'a',
  company: 'Shopee',
  position: 'Backend Engineer',
  status: 'saved',
  contacts: [],
  createdAt: '',
  updatedAt: '',
  ...extra,
});

/** What the six columns of an application come back as. */
const roundTrip = (extra: Partial<JobApplication>) => {
  const { rows, skipped } = parseApplicationsCsv(applicationsToCsv([application(extra)]));
  assert.equal(skipped, 0);
  assert.equal(rows.length, 1);
  return rows[0];
};

describe('applicationsToCsv and parseApplicationsCsv', () => {
  it('bring back commas, quotes, line breaks and Vietnamese text', () => {
    const extra = {
      company: 'Công ty "Đất Việt", chi nhánh Huế',
      position: 'Kỹ sư phần mềm',
      status: 'interviewing' as const,
      salaryRange: '35–50 triệu, thưởng "tháng 13"',
      jobUrl: 'https://example.com/?a=1,2',
      notes: 'Vòng 1: xong\nVòng 2: 14:00 thứ Sáu\r\n\nHỏi về "cache", lương',
    };
    const row = roundTrip(extra);
    for (const [key, value] of Object.entries(extra)) assert.equal(row[key as keyof typeof row], value);
  });

  it('keep the header that earlier exports had', () => {
    assert.equal(applicationsToCsv([]).trim(), HEADER);
  });

  it('import what an earlier version exported', () => {
    const { rows } = parseApplicationsCsv(`${HEADER}\n"Tiki","Dev ""BE""","offer","","",""`);
    assert.deepEqual(rows, [
      {
        company: 'Tiki',
        position: 'Dev "BE"',
        status: 'offer',
        salaryRange: null,
        jobUrl: null,
        notes: null,
        resumeId: null,
        coverLetterId: null,
        jobDescription: null,
        appliedAt: null,
        followUpAt: null,
      },
    ]);
  });

  it('never write a cell a spreadsheet would run, and bring the text back unchanged', () => {
    for (const notes of ['=1+1', '+84 912', '-', '@SUM(A1)', "'=1", "''+1", ' =1', '\t=1', "'quoted'", "it's"]) {
      const csv = applicationsToCsv([application({ notes })]);
      const cell = csv.slice(csv.lastIndexOf(',') + 1);
      assert.doesNotMatch(cell, /^"?\s*[=+\-@]/, notes);
      assert.equal(roundTrip({ notes }).notes, notes, notes);
    }
    const row = roundTrip({ company: '=cmd', position: '@home', salaryRange: '-5%' });
    assert.deepEqual([row.company, row.position, row.salaryRange], ['=cmd', '@home', '-5%']);
  });
});

describe('parseApplicationsCsv', () => {
  it('counts rows without a company or a position as skipped', () => {
    const { rows, skipped } = parseApplicationsCsv(`${HEADER}\nTiki,\n,Dev\n  ,Dev\nVNG,Dev\nonly`);
    assert.deepEqual(rows.map((row) => row.company), ['VNG']);
    assert.equal(skipped, 4);
  });

  it('does not count blank lines', () => {
    const { rows, skipped } = parseApplicationsCsv(`${HEADER}\r\n\r\nVNG,Dev\r\n  \r\n,,,,,\r\n`);
    assert.equal(rows.length, 1);
    assert.equal(skipped, 0);
  });

  it('turns an unknown status into saved, and reads a known one in any case', () => {
    const { rows } = parseApplicationsCsv(`${HEADER}\nA,Dev,hired\nB,Dev,\nC,Dev, Offer `);
    assert.deepEqual(rows.map((row) => row.status), ['saved', 'saved', 'offer']);
  });

  it('gives nothing for an empty file or a header alone', () => {
    for (const text of ['', '\uFEFF', '\n\n', HEADER, `${HEADER}\n`]) {
      assert.deepEqual(parseApplicationsCsv(text), { rows: [], skipped: 0 });
    }
  });

  it('ignores a byte order mark', () => {
    assert.equal(parseApplicationsCsv(`\uFEFF${HEADER}\nVNG,Dev`).rows.length, 1);
  });

  it('keeps the text of a quote that never closes', () => {
    const { rows } = parseApplicationsCsv(`${HEADER}\nVNG,Dev,saved,,,"half`);
    assert.equal(rows[0].notes, 'half');
  });
});
