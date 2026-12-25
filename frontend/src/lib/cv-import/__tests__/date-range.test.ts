import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isDateLine, joinBrokenPeriods, readDates } from '../date-range.ts';

const read = (text: string) => {
  const dates = readDates(text);
  return dates && [dates.startDate, dates.endDate, dates.withoutDate];
};

describe('readDates', () => {
  const PERIODS: [string, string, string | null][] = [
    ['03/2019 – Hiện tại', '03/2019', null],
    ['3/2019-nay', '3/2019', null],
    ['03.2019 - 02.2021', '03.2019', '02.2021'],
    ['03-2019 đến 02-2021', '03-2019', '02-2021'],
    ['Tháng 3/2019 - Tháng 2/2021', 'Tháng 3/2019', 'Tháng 2/2021'],
    ['Tháng 3 năm 2019 - nay', 'Tháng 3 năm 2019', null],
    ['Từ năm 2019 đến năm 2021', '2019', '2021'],
    ['Mar 2019 - Present', 'Mar 2019', null],
    ['Sept. 2019 to May 2021', 'Sept. 2019', 'May 2021'],
    ['March 2019 – Until now', 'March 2019', null],
    ['Summer 2018 - Fall 2018', 'Summer 2018', 'Fall 2018'],
    ['2019-2021', '2019', '2021'],
    ['2019-03 - 2021-12', '2019-03', '2021-12'],
    ['2019-03-01 – 2021-12-31', '2019-03-01', '2021-12-31'],
    ['2019/03 ~ 2021/12', '2019/03', '2021/12'],
    ['2019年3月〜現在', '2019年3月', null],
    ['2019年3月 ～ 2021年12月', '2019年3月', '2021年12月'],
    ['2019年3月から2021年12月まで', '2019年3月', '2021年12月'],
    ['平成28年4月〜令和元年5月', '平成28年4月', '令和元年5月'],
    ['2019年3月至今', '2019年3月', null],
    ['2019年 - 2021年', '2019年', '2021年'],
    ['2019.03 - 至今', '2019.03', null],
    ['2019년 3월 ~ 재직중', '2019년 3월', null],
    ['2019. 03 ~ 2021. 12', '2019. 03', '2021. 12'],
    ['2019年3月〜', '2019年3月', null],
    ['Since 2019', '2019', null],
    ['(03/2019 – 02/2021)', '03/2019', '02/2021'],
    ['Thời gian: 03/2019 - 02/2021', '03/2019', '02/2021'],
  ];
  for (const [text, start, end] of PERIODS) {
    it(text, () => {
      assert.deepEqual(read(text), [start, end, '']);
      assert.equal(readDates(text)?.isRange, true);
      assert.equal(isDateLine(text), true);
    });
  }

  it('takes the dates out of a line, and the brackets around them', () => {
    assert.deepEqual(read('Kế toán (2019 - 2021)'), ['2019', '2021', 'Kế toán']);
    assert.deepEqual(read('Kế toán (CPA) | 2019 - 2021 | Hà Nội'), ['2019', '2021', 'Kế toán (CPA) | Hà Nội']);
    assert.deepEqual(read('Marketing   2014 - 2016'), ['2014', '2016', 'Marketing']);
  });

  it('knows what is no date', () => {
    assert.equal(readDates('1000 - 2000 khách')?.isRange, false);
    for (const text of ['0987 654 321', 'ISO 9001', '320 - 450 người', 'Marketing', 'Junior 1']) {
      assert.equal(readDates(text), null, text);
    }
  });

  it('a date inside a sentence does not stand apart', () => {
    assert.equal(readDates('Tăng doanh thu giai đoạn 2019 - 2021 thêm 30%')?.isApart, false);
    assert.equal(readDates('Kế toán | 2019 - 2021 | Hà Nội')?.isApart, true);
  });

  it('how long it was is no name', () => {
    assert.equal(isDateLine('March 2019 - Present (5 years 10 months)'), true);
    assert.equal(isDateLine('2019年3月〜2021年2月（2年）'), true);
    assert.equal(isDateLine('March 2019 - Present (part-time)'), false);
  });
});

it('a period broken by a narrow column is one again', () => {
  assert.deepEqual(joinBrokenPeriods(['03/2019 -', 'Hiện tại', 'Kế toán']), ['03/2019 - Hiện tại', 'Kế toán']);
  assert.deepEqual(joinBrokenPeriods(['Mar 2019 –', 'Feb 2021']), ['Mar 2019 – Feb 2021']);
  assert.deepEqual(joinBrokenPeriods(['Kế toán -', '2019']), ['Kế toán -', '2019']);
});
