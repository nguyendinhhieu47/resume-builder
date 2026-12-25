import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseResumeText } from '../parse-text.ts';
import { reconstructPdfPageLines } from '../pdf-layout.ts';

const TOP = 'Lê Hoàng Phúc\nphuc.le@example.com | 0905 123 456';
const ROWS = ['06/2018 - 02/2021  Công ty TNHH Sao Khuê  Chuyên viên Kinh doanh', '08/2016 - 05/2018  Siêu thị Thu Bồn  Nhân viên Bán hàng'];
const read = (...lines: string[]) => parseResumeText([TOP, ...lines].join('\n'));

describe('jobs in a table with a header row', () => {
  const HEADERS = [
    'Thời gian  Công ty  Vị trí', 'THỜI GIAN | CÔNG TY | VỊ TRÍ | MÔ TẢ CÔNG VIỆC', '| STT | Thời gian | Đơn vị công tác | Chức vụ |', 'Thời gian Công ty Vị trí',
    'Period  Company  Position', 'From\tTo\tEmployer\tJob title', '期間  会社名  役職', '时间  公司  职位', '기간  회사명  직책',
  ];

  it('the names of the columns are no part of a job, and the person is told of the table', () => {
    for (const header of HEADERS) {
      const { content, review, warnings } = read('KINH NGHIỆM LÀM VIỆC', header, ...ROWS, 'HỌC VẤN', 'Đại học Duy Tân', '2010 - 2014');
      assert.deepEqual(content.experience.map(({ company, startDate, endDate }) => [company, startDate, endDate]), [['Công ty TNHH Sao Khuê', '06/2018', '02/2021'], ['Siêu thị Thu Bồn', '08/2016', '05/2018']], header);
      assert.deepEqual(warnings, ['table'], header);
      assert.deepEqual(review?.notImported, [], `${header}: what is in a job is not listed as well`);
      assert.equal(content.education[0].institution, 'Đại học Duy Tân', header);
    }
  });

  it('so are those of schools', () => {
    const { content, review, warnings } = read('HỌC VẤN', 'Thời gian  Trường  Chuyên ngành', '2010 - 2014  Đại học Duy Tân  Quản trị Kinh doanh', 'KỸ NĂNG', 'Excel');
    assert.equal(content.education.length, 1);
    assert.ok(!JSON.stringify(content).includes('Thời gian'));
    assert.deepEqual([warnings, review?.notImported], [['table'], []]);
  });

  it('in a Word file each cell is a line, also those of the header', () => {
    const cells = ['Thời gian', 'Công ty', 'Vị trí', '06/2018 - 02/2021', 'Công ty TNHH Sao Khuê', 'Chuyên viên Kinh doanh'];
    const jobs = read('KINH NGHIỆM LÀM VIỆC', ...cells);
    assert.deepEqual(jobs.content.experience.map(({ company, position, startDate }) => [company, position, startDate]), [['Công ty TNHH Sao Khuê', 'Chuyên viên Kinh doanh', '06/2018']]);
    assert.deepEqual([jobs.warnings, jobs.review?.notImported], [['table'], []]);
    // "Bằng cấp" is a section as well as a column.
    for (const names of [['Bằng cấp', 'Thời gian', 'Trường', 'Chuyên ngành'], ['Học vấn', 'Thời gian', 'Trường', 'Bằng cấp']]) {
      const schools = read(...names, '2010 - 2014', 'Đại học Duy Tân', 'Cử nhân Quản trị Kinh doanh');
      assert.deepEqual(schools.content.education.map(({ institution, startDate }) => [institution, startDate]), [['Đại học Duy Tân', '2010']], names[0]);
      assert.deepEqual([schools.warnings, schools.review?.notImported], [['table'], []], names[0]);
    }
  });

  it('a line with other words, or with two names, is text', () => {
    for (const line of ['Company, location and position of each branch', 'Mô tả công việc:', 'Vị trí  Công ty']) {
      const { review, warnings } = read('EXPERIENCE', 'Accountant', 'Harbor Light Foods', '2017 - 2020', `• ${line}`);
      assert.deepEqual([review?.notImported, warnings], [[], []], line);
    }
  });

  it('a table with short cells is no two columns', () => {
    const table = [
      ['Period', 'Company', 'Position'], ['Apr 2020 – Present', 'Harbor Light Foods', 'Senior Accountant'], ['Jan 2017 – Mar 2020', 'Cedar Valley Hospital', 'Accountant'],
      ['Jul 2014 – Dec 2016', 'Lakeside Library', 'Cashier'], ['Jan 2012 – Jun 2014', 'Blue Finch', 'Trainee'],
    ];
    const cell = (text: string, x: number, y: number) => ({ x, y, width: text.length * 5, height: 10, text });
    const spans = [cell('WORK EXPERIENCE', 50, 700), ...table.flatMap((row, index) => row.map((text, column) => cell(text, [50, 180, 380][column], 680 - index * 18)))];
    assert.deepEqual(reconstructPdfPageLines(spans, 595, 842), ['WORK EXPERIENCE', ...table.map((row) => row.join('  '))]);
  });
});
