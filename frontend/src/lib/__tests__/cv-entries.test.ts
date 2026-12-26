import assert from 'node:assert/strict';
import test from 'node:test';

import { periodText, printedDate } from '../cv-entries.ts';

test('a stored date is printed as month and year', () => {
  assert.equal(printedDate('2021-09-01'), '09/2021');
  assert.equal(printedDate(' 2021-9 '), '09/2021');
  assert.equal(printedDate('2021-09', 'vi'), '09/2021');
  for (const lang of ['ja', 'ko', 'zh-CN', 'zh-TW']) assert.equal(printedDate('2021-09-01', lang), '2021/09');
});

test('anything else is printed as it was typed', () => {
  for (const text of ['09/2021', 'Sep 2021', '2021', '2019-20', '2021-00', 'Tháng 9 năm 2021', '01-09-2021']) {
    assert.equal(printedDate(text), text);
  }
  assert.equal(printedDate(undefined), '');
  assert.equal(printedDate(null), '');
});

test('a period has both its dates in one form', () => {
  assert.equal(periodText({ startDate: '2017-09-01', endDate: '2021-06-30' }, 'Present'), '09/2017 – 06/2021');
  assert.equal(periodText({ startDate: '2021-07', endDate: '2022-01', isCurrentRole: true }, 'Present'), '07/2021 – Present');
  assert.equal(periodText({ startDate: '2021-07', endDate: null }, '現在', 'ja'), '2021/07 – 現在');
  assert.equal(periodText({ startDate: '', endDate: '2020-02' }, 'Present'), '02/2020');
  assert.equal(periodText({}, 'Present'), '');
});
