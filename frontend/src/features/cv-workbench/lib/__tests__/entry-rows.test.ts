import assert from 'node:assert/strict';
import test from 'node:test';

import { BLANK_CV } from '../cv-history-reducer.ts';
import { formatPeriod, getEntryRows, rowAfterRemoval } from '../entry-rows.ts';

const vi = { locale: 'vi', present: 'nay', levelOf: (level: string) => `mức ${level}` };

test('a period is written in the order of the language', () => {
  const dates = { startDate: '2022-04-01', endDate: '2023-11' };
  assert.equal(formatPeriod(dates, vi), '04/2022 – 11/2023');
  assert.equal(formatPeriod(dates, { locale: 'ja', present: '現在' }), '2022/04 – 2023/11');
});

test('a current role has no end, whatever end date is stored', () => {
  assert.equal(formatPeriod({ startDate: '2022-04', endDate: '2023-01', isCurrentRole: true }, vi), '04/2022 – nay');
});

test('years and free text stay as they were typed, and a missing side is left out', () => {
  assert.equal(formatPeriod({ startDate: '2019', endDate: 'Hè 2020' }, vi), '2019 – Hè 2020');
  assert.equal(formatPeriod({ startDate: '2022-13', endDate: null }, vi), '2022-13');
  assert.equal(formatPeriod({ startDate: ' ', endDate: '2020-02' }, vi), '02/2020');
  assert.equal(formatPeriod({ startDate: '', endDate: null }, vi), '');
  assert.equal(formatPeriod({ startDate: '', endDate: null, isCurrentRole: true }, vi), '');
});

test('rows say what and when', () => {
  const content = {
    ...BLANK_CV.content,
    experience: [
      { id: 'e', company: 'Acme', position: 'Lead', startDate: '2022-04', endDate: null, isCurrentRole: true, highlights: [], hidden: true },
    ],
    education: [
      { id: 'd', institution: 'HUST', degree: 'BSc', field: '', startDate: '2015-09', endDate: '2019-06', highlights: [], hidden: false },
    ],
    awards: [{ id: 'a', title: 'Prize', awarder: 'ACM', date: '2021', hidden: false }],
    skills: [{ name: 'Backend', category: 'General', keywords: ['Go', 'Rust'], hidden: false }],
  };
  assert.deepEqual(getEntryRows(content, 'experience', vi), [
    { id: 'e', title: 'Lead', detail: 'Acme · 04/2022 – nay', isHidden: true },
  ]);
  assert.equal(getEntryRows(content, 'education', vi)[0].detail, 'BSc · 09/2015 – 06/2019');
  assert.equal(getEntryRows(content, 'awards', vi)[0].detail, 'ACM · 2021');
  assert.deepEqual(getEntryRows(content, 'skills', vi)[0], { id: 'skill-0', title: 'Backend', detail: 'Go, Rust', isHidden: false });
  assert.deepEqual(getEntryRows(content, 'languages', vi), []);
  const languages = [{ id: 'l', language: 'Anh', fluency: 'fluent' as const, hidden: false }];
  assert.equal(getEntryRows({ ...content, languages }, 'languages', vi)[0].detail, 'mức fluent');
});

test('after a delete the focus goes to the next entry, else the one before, also without ids', () => {
  const group = (name: string) => ({ name, category: '', keywords: [], hidden: false });
  const rowsOf = (...names: string[]) =>
    getEntryRows({ ...BLANK_CV.content, skills: names.map(group) }, 'skills', vi);
  // The next group takes over the position, and with it the id, of the deleted one.
  assert.equal(rowsOf('X', 'Y', 'Z')[1].id, rowsOf('X', 'Z')[1].id);

  assert.equal(rowAfterRemoval(rowsOf('X', 'Z'), 1)?.title, 'Z');
  assert.equal(rowAfterRemoval(rowsOf('X', 'Y'), 2)?.title, 'Y');
  assert.equal(rowAfterRemoval([], 0), undefined);
});
