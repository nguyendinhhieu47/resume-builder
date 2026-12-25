import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseResumeText } from '../parse-text.ts';

type Job = [position: string, company: string, start: string, end: string | null, highlights: string[], location?: string];
type School = [degree: string, institution: string, start: string, end: string | null, highlights?: string[]];

const HEAD = 'Lê Minh Khuê\nkhue.le@example.com | 0900 000 001\n';
const parse = (heading: string, body: string) =>
  parseResumeText(`${HEAD}\n${heading}\n${body}`, { sourceFormat: 'pdf' });

/** `endDate: null` stands for a job that goes on. */
function jobsOf(body: string, heading = 'Kinh nghiệm làm việc'): Job[] {
  return parse(heading, body).content.experience.map((job) => {
    assert.equal(job.endDate === null, job.isCurrentRole, `open end and current role agree: ${JSON.stringify(job)}`);
    const row: Job = [job.position, job.company, job.startDate, job.endDate, job.highlights];
    return job.location ? at(row, job.location) : row;
  });
}
const schoolsOf = (body: string, heading = 'Học vấn'): School[] =>
  parse(heading, body).content.education.map((school) => [
    [school.degree, school.field].filter(Boolean).join(', '), school.institution, school.startDate, school.endDate,
    ...(school.highlights.length > 0 ? [school.highlights] : []),
  ] as School);

const words = (text: string) => text.replace(/([入退]社|現在に至る)/g, ' $1 ').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Said by the field itself: the end of a job that goes on, the joint of a period, the name of a field. */
const SAID = new Set(words('入社 退社 現在に至る hiện tại nay present now 現在 현재 至今 đến to từ from tháng công ty vị trí thời gian'));
/** The words of the text that are nowhere in the result. */
function vanished(heading: string, body: string): string[] {
  const { content } = parse(heading, body);
  const kept = new Set(words(JSON.stringify(content, (key, value) => (key === 'id' ? undefined : value))));
  return words(body).filter((word) => !kept.has(word) && !SAID.has(word));
}

const LEAD = ['Trưởng nhóm Tuyển dụng', 'Công ty Cổ phần Dệt may Sao Mai'] as const;
const CLERK = ['Nhân viên Hành chính', 'Công ty TNHH Thủy sản Gió Biển'] as const;
const HIRED = 'Tuyển 320 công nhân trong sáu tháng';
const FILES = 'Quản lý hồ sơ của 500 người lao động';
const TWO: Job[] = [
  [...LEAD, '03/2019', null, [HIRED]],
  [...CLERK, '06/2016', '02/2019', [FILES]],
];

const at = (job: Job, place: string): Job => [job[0], job[1], job[2], job[3], job[4], place];

const LAYOUTS: Record<string, { text: string; jobs: Job[]; heading?: string }> = {
  'dates after title and company': {
    text: `${LEAD.join('\n')}\n03/2019 - Hiện tại\n• ${HIRED}\n${CLERK.join('\n')}\n06/2016 - 02/2019\n• ${FILES}`,
    jobs: TWO,
  },
  'dates after company and title': {
    text: `${LEAD[1]}\n${LEAD[0]}\n03/2019 - Hiện tại\n• ${HIRED}\n${CLERK[1]}\n${CLERK[0]}\n06/2016 - 02/2019\n• ${FILES}`,
    jobs: TWO,
  },
  'dates before company and title': {
    text: `03/2019 - Hiện tại\n${LEAD[1]}\n${LEAD[0]}\n• ${HIRED}\n06/2016 - 02/2019\n${CLERK[1]}\n${CLERK[0]}\n• ${FILES}`,
    jobs: TWO,
  },
  'dates before title and company': {
    text: `03/2019 - Hiện tại\n${LEAD.join('\n')}\n• ${HIRED}\n06/2016 - 02/2019\n${CLERK.join('\n')}\n• ${FILES}`,
    jobs: TWO,
  },
  'dates between title and company': {
    text: `${LEAD[0]}\n03/2019 - Hiện tại\n${LEAD[1]}\n• ${HIRED}\n${CLERK[0]}\n06/2016 - 02/2019\n${CLERK[1]}\n• ${FILES}`,
    jobs: TWO,
  },
  'dates between company and title': {
    text: `${LEAD[1]}\n03/2019 - Hiện tại\n${LEAD[0]}\n• ${HIRED}\n${CLERK[1]}\n06/2016 - 02/2019\n${CLERK[0]}\n• ${FILES}`,
    jobs: TWO,
  },
  'dates at the right of the title': {
    text: `${LEAD[0]}    03/2019 - Hiện tại\n${LEAD[1]}\n• ${HIRED}\n${CLERK[0]}\t\t06/2016 - 02/2019\n${CLERK[1]}\n• ${FILES}`,
    jobs: TWO,
  },
  'dates at the right of the company, title below': {
    text: `${LEAD[1]}    03/2019 - Hiện tại\n${LEAD[0]}\n• ${HIRED}\n${CLERK[1]}    06/2016 - 02/2019\n${CLERK[0]}\n• ${FILES}`,
    jobs: TWO,
  },
  'company above, title with the dates': {
    text: `${LEAD[1]}\n${LEAD[0]}    03/2019 - Hiện tại\n• ${HIRED}\n${CLERK[1]}\n${CLERK[0]}    06/2016 - 02/2019\n• ${FILES}`,
    jobs: TWO,
  },
  'dates at the left of the title': {
    text: `03/2019 - Hiện tại    ${LEAD[0]}\n${LEAD[1]}\n• ${HIRED}\n06/2016 - 02/2019    ${CLERK[0]}\n${CLERK[1]}\n• ${FILES}`,
    jobs: TWO,
  },
  'all on one line, title first': {
    text: `${LEAD.join(' | ')} | 03/2019 - Hiện tại\n• ${HIRED}\n${CLERK.join(' | ')} | 06/2016 - 02/2019\n• ${FILES}`,
    jobs: TWO,
  },
  'all on one line, company first, dates in brackets': {
    text: `${LEAD[1]} – ${LEAD[0]} (03/2019 – Hiện tại)\n• ${HIRED}\n${CLERK[1]} – ${CLERK[0]} (06/2016 – 02/2019)\n• ${FILES}`,
    jobs: TWO,
  },
  'a place on a line of its own': {
    text: `${LEAD.join('\n')}\nĐà Nẵng\n03/2019 - Hiện tại\n• ${HIRED}\n${CLERK.join('\n')}\nHà Nội, Việt Nam\n06/2016 - 02/2019\n• ${FILES}`,
    jobs: [at(TWO[0], 'Đà Nẵng'), at(TWO[1], 'Hà Nội, Việt Nam')],
  },
  'a place behind the company': {
    text: `${LEAD[0]}\n${LEAD[1]}, Đà Nẵng\n03/2019 - Hiện tại\n• ${HIRED}\n${CLERK[0]}\n${CLERK[1]} | Hà Nội\n06/2016 - 02/2019\n• ${FILES}`,
    jobs: [at(TWO[0], 'Đà Nẵng'), at(TWO[1], 'Hà Nội')],
  },
  'a place below the dates': {
    text: `${LEAD.join('\n')}\n03/2019 - Hiện tại\nĐà Nẵng\n• ${HIRED}\n${CLERK.join('\n')}\n06/2016 - 02/2019\nHà Nội\n• ${FILES}`,
    jobs: [at(TWO[0], 'Đà Nẵng'), at(TWO[1], 'Hà Nội')],
  },
  'no bullets, dates last': {
    text: `${LEAD.join('\n')}\n03/2019 - Hiện tại\n${CLERK.join('\n')}\n06/2016 - 02/2019`,
    jobs: [[...LEAD, '03/2019', null, []], [...CLERK, '06/2016', '02/2019', []]],
  },
  'no bullets, dates first': {
    text: `03/2019 - Hiện tại\n${LEAD[1]}\n${LEAD[0]}\n06/2016 - 02/2019\n${CLERK[1]}\n${CLERK[0]}`,
    jobs: [[...LEAD, '03/2019', null, []], [...CLERK, '06/2016', '02/2019', []]],
  },
  'no bullets, dates between': {
    text: `${LEAD[0]}\n03/2019 - Hiện tại\n${LEAD[1]}\n${CLERK[0]}\n06/2016 - 02/2019\n${CLERK[1]}`,
    jobs: [[...LEAD, '03/2019', null, []], [...CLERK, '06/2016', '02/2019', []]],
  },
  'what was done as plain lines, no bullets': {
    text: `${LEAD.join('\n')}\n03/2019 - Hiện tại\n${HIRED}.\n${FILES}.\n${CLERK.join('\n')}\n06/2016 - 02/2019\nQuản lý kho vật tư văn phòng.`,
    jobs: [[...LEAD, '03/2019', null, [`${HIRED}.`, `${FILES}.`]], [...CLERK, '06/2016', '02/2019', ['Quản lý kho vật tư văn phòng.']]],
  },
  'a bullet that runs over two lines before the next job': {
    text: `${LEAD.join('\n')}\n03/2019 - Hiện tại\n• Xây dựng quy trình phỏng vấn mới cho toàn bộ khối sản xuất cùng với\nPhòng Đào tạo và các xưởng may\n${CLERK.join('\n')}\n06/2016 - 02/2019\n• ${FILES}`,
    jobs: [
      [...LEAD, '03/2019', null, ['Xây dựng quy trình phỏng vấn mới cho toàn bộ khối sản xuất cùng với Phòng Đào tạo và các xưởng may']],
      TWO[1],
    ],
  },
  'two jobs at one company, company above both': {
    text: `${LEAD[1]}\n${LEAD[0]}\n03/2019 - Hiện tại\n• ${HIRED}\nChuyên viên Nhân sự\n06/2016 - 02/2019\n• ${FILES}`,
    jobs: [TWO[0], ['Chuyên viên Nhân sự', LEAD[1], '06/2016', '02/2019', [FILES]]],
  },
  'two jobs at one company, titles with their dates': {
    text: `${LEAD[1]}\n${LEAD[0]}    03/2019 - Hiện tại\n• ${HIRED}\nChuyên viên Nhân sự    06/2016 - 02/2019\n• ${FILES}`,
    jobs: [TWO[0], ['Chuyên viên Nhân sự', LEAD[1], '06/2016', '02/2019', [FILES]]],
  },
  'two jobs at one company that has dates of its own': {
    text: `${LEAD[1]}    06/2016 - Hiện tại\n${LEAD[0]}    03/2019 - Hiện tại\n• ${HIRED}\nChuyên viên Nhân sự    06/2016 - 02/2019\n• ${FILES}`,
    jobs: [TWO[0], ['Chuyên viên Nhân sự', LEAD[1], '06/2016', '02/2019', [FILES]]],
  },
  'fields with their names': {
    text: `Thời gian: 03/2019 - nay\nCông ty: Sao Mai\nVị trí: Trưởng nhóm\n- ${HIRED}\nThời gian: 06/2016 - 02/2019\nCông ty: Gió Biển\nVị trí: Hành chính\n- ${FILES}`,
    jobs: [['Trưởng nhóm', 'Sao Mai', '03/2019', null, [HIRED]], ['Hành chính', 'Gió Biển', '06/2016', '02/2019', [FILES]]],
  },
  'English dates in words, no known words in the names': {
    heading: 'Work Experience',
    text: 'Senior Recruiter\nBluewater\nMar 2019 - Present\n• Hired 320 people in six months\n• Cut staff turnover from 18% to 9%\nOffice Assistant\nPinecrest\nJune 2016 – February 2019\n• Kept the files of 500 employees',
    jobs: [
      ['Senior Recruiter', 'Bluewater', 'Mar 2019', null, ['Hired 320 people in six months', 'Cut staff turnover from 18% to 9%']],
      ['Office Assistant', 'Pinecrest', 'June 2016', 'February 2019', ['Kept the files of 500 employees']],
    ],
  },
  'years only, company first': {
    heading: 'Experience',
    text: 'Bluewater Ltd.\nSenior Recruiter\n2019 - 2021\n• Hired 320 people\nPinecrest Inc.\nOffice Assistant\n2016 - 2019\n• Kept the files',
    jobs: [['Senior Recruiter', 'Bluewater Ltd.', '2019', '2021', ['Hired 320 people']], ['Office Assistant', 'Pinecrest Inc.', '2016', '2019', ['Kept the files']]],
  },
  'Japanese dates before the names': {
    heading: '職務経歴',
    text: '2019年3月〜現在\n株式会社あおぞら商事\n採用担当\n・半年で320名を採用\n2016年6月～2019年2月\n有限会社みなと水産\n事務職\n・500名分の書類を管理',
    jobs: [['採用担当', '株式会社あおぞら商事', '2019年3月', null, ['半年で320名を採用']], ['事務職', '有限会社みなと水産', '2016年6月', '2019年2月', ['500名分の書類を管理']]],
  },
  'a Japanese period without an end': {
    heading: '職歴',
    text: '株式会社あおぞら商事\n採用担当\n2019年3月〜\n・半年で320名を採用',
    jobs: [['採用担当', '株式会社あおぞら商事', '2019年3月', null, ['半年で320名を採用']]],
  },
  'Japanese rows for coming and leaving': {
    heading: '職歴',
    text: '2016年6月 有限会社みなと水産 入社\n2019年2月 有限会社みなと水産 退社\n2019年3月 株式会社あおぞら商事 入社\n現在に至る',
    jobs: [['', '有限会社みなと水産', '2016年6月', '2019年2月', []], ['', '株式会社あおぞら商事', '2019年3月', null, []]],
  },
  'how long it was, between the lines': {
    heading: 'Experience',
    text: 'Bluewater\n5 years 10 months\nLead Recruiter\nMarch 2021 - Present (3 years 10 months)\nAustin, TX\nBuilt the team.\nRecruiter\nMarch 2019 - March 2021 (2 years 1 month)\nHired 320 people.',
    jobs: [
      ['Lead Recruiter', 'Bluewater', 'March 2021', null, ['5 years 10 months', '(3 years 10 months)', 'Built the team.'], 'Austin, TX'],
      ['Recruiter', 'Bluewater', 'March 2019', 'March 2021', ['(2 years 1 month)', 'Hired 320 people.'], 'Austin, TX'],
    ],
  },
  'months in Vietnamese words': {
    text: `${LEAD.join('\n')}\nTừ tháng 3/2019 đến nay\n• ${HIRED}\n${CLERK.join('\n')}\nTháng 6/2016 – Tháng 2/2019\n• ${FILES}`,
    jobs: [[...LEAD, 'tháng 3/2019', null, [HIRED]], [...CLERK, 'Tháng 6/2016', 'Tháng 2/2019', [FILES]]],
  },
  'Chinese and Korean dates': {
    heading: '경력',
    text: '주식회사 푸른바다\n채용 담당\n2019년 3월 ~ 현재\n• 320명 채용\n솔숲 주식회사\n사무 보조\n2016.06 ~ 2019.02\n• 서류 관리',
    jobs: [['채용 담당', '주식회사 푸른바다', '2019년 3월', null, ['320명 채용']], ['사무 보조', '솔숲 주식회사', '2016.06', '2019.02', ['서류 관리']]],
  },
  'a period broken over two lines': {
    text: `${LEAD.join('\n')}\n03/2019 -\nHiện tại\n• ${HIRED}`,
    jobs: [TWO[0]],
  },
  'an empty line between the jobs': {
    text: `${LEAD.join('\n')}\n03/2019 - Hiện tại\n- ${HIRED}\n\n${CLERK.join('\n')}\n06/2016 - 02/2019\n- ${FILES}`,
    jobs: TWO,
  },
  'an empty line between all lines': {
    text: `${LEAD.join('\n\n')}\n\n03/2019 - Hiện tại\n\n- ${HIRED}\n\n${CLERK.join('\n\n')}\n\n06/2016 - 02/2019\n\n- ${FILES}`,
    jobs: TWO,
  },
};

describe('jobs are read whole, wherever the dates stand', () => {
  for (const [name, { text, jobs, heading }] of Object.entries(LAYOUTS)) {
    it(name, () => {
      assert.deepEqual(jobsOf(text, heading), jobs);
      assert.deepEqual(vanished(heading ?? 'Kinh nghiệm làm việc', text), []);
      assert.deepEqual(parse(heading ?? 'Kinh nghiệm làm việc', text).review?.notImported, []);
    });
  }
});

describe('when it is not sure, lines stay in the entry they are in', () => {
  it('a period inside a bullet starts no job', () => {
    const text = `${LEAD.join('\n')}\n03/2019 - Hiện tại\n• Tăng doanh thu giai đoạn 2019 - 2021 thêm 30%\n• ${HIRED}`;
    assert.deepEqual(jobsOf(text), [[...LEAD, '03/2019', null, ['Tăng doanh thu giai đoạn 2019 - 2021 thêm 30%', HIRED]]]);
  });

  it('the dates of a project inside a job make no job', () => {
    const text = `${LEAD.join('\n')}\n03/2019 - Hiện tại\n• Số hóa hồ sơ\n06/2019 - 12/2019\n• ${HIRED}`;
    const jobs = jobsOf(text);
    assert.equal(jobs.length, 1);
    assert.deepEqual(jobs[0][4], ['Số hóa hồ sơ', '06/2019 - 12/2019', HIRED]);
  });

  it('a short line between two bullets is a bullet, not a job', () => {
    const text = `${LEAD.join('\n')}\n03/2019 - Hiện tại\n• ${HIRED}\nKết quả khác\n• Giải thưởng quý`;
    assert.deepEqual(jobsOf(text), [[...LEAD, '03/2019', null, [HIRED, 'Kết quả khác', 'Giải thưởng quý']]]);
  });

  it('a job with one name has an empty field, not an invented one', () => {
    assert.deepEqual(jobsOf(`Kế toán trưởng\n2019 - 2021\n• ${FILES}`), [['Kế toán trưởng', '', '2019', '2021', [FILES]]]);
    assert.deepEqual(jobsOf(`Công ty Sao Mai\n2019 - 2021\n• ${FILES}`), [['', 'Công ty Sao Mai', '2019', '2021', [FILES]]]);
  });

  it('a sum of people is not a period', () => {
    const text = `${LEAD.join('\n')}\n03/2019 - Hiện tại\nPhục vụ 1000 - 2000 khách mỗi ngày`;
    assert.deepEqual(jobsOf(text), [[...LEAD, '03/2019', null, ['Phục vụ 1000 - 2000 khách mỗi ngày']]]);
  });
});

describe('schools are read whole', () => {
  const DEGREE = 'Cử nhân Quản trị Nhân lực';
  const SCHOOL = 'Trường Đại học Kinh tế - Đại học Sông Hàn';
  const TABLE: Record<string, { text: string; schools: School[]; heading?: string }> = {
    'dates last': { text: `${DEGREE}\n${SCHOOL}\n2012 - 2016`, schools: [[DEGREE, SCHOOL, '2012', '2016']] },
    'dates first': { text: `2012 - 2016\n${SCHOOL}\n${DEGREE}`, schools: [[DEGREE, SCHOOL, '2012', '2016']] },
    'dates between': { text: `${SCHOOL}\n2012 - 2016\n${DEGREE}`, schools: [[DEGREE, SCHOOL, '2012', '2016']] },
    'the year of the degree alone': { text: `${DEGREE}\n${SCHOOL}\n2016`, schools: [[DEGREE, SCHOOL, '', '2016']] },
    'two schools, one without a degree': {
      text: `${DEGREE}\n${SCHOOL}\n2012 - 2016\nXếp loại: Giỏi\nTrường THPT Hoa Phượng\n2009 - 2012`,
      schools: [[DEGREE, SCHOOL, '2012', '2016', ['Xếp loại: Giỏi']], ['', 'Trường THPT Hoa Phượng', '2009', '2012']],
    },
    'English': {
      heading: 'Education',
      text: 'Bachelor of Science in Biology\nRiverside University\nSep 2012 - Jun 2016\n• Thesis on river plants',
      schools: [['Bachelor of Science, Biology', 'Riverside University', 'Sep 2012', 'Jun 2016', ['Thesis on river plants']]],
    },
    'Japanese': { heading: '学歴', text: '2012年4月〜2016年3月\nみなと大学\n経済学部', schools: [['経済学部', 'みなと大学', '2012年4月', '2016年3月']] },
  };
  for (const [name, { text, schools, heading }] of Object.entries(TABLE)) {
    it(name, () => {
      assert.deepEqual(schoolsOf(text, heading), schools);
      assert.deepEqual(vanished(heading ?? 'Học vấn', text.replace(' in Biology', ' Biology')), []);
    });
  }

  it('the grade goes to its field', () => {
    const [school] = parse('Học vấn', `${DEGREE}\n${SCHOOL}\n2012 - 2016\nGPA: 3.6/4.0`).content.education;
    assert.deepEqual([school.gpa, school.highlights], ['3.6/4.0', []]);
  });
});

describe('nothing is invented', () => {
  it('skills without a group have no name', () => {
    const { skills } = parse('Kỹ năng', 'Phỏng vấn, Luật Lao động, Excel').content;
    assert.deepEqual(skills.map(({ name, keywords }) => [name, keywords]), [['', ['Phỏng vấn', 'Luật Lao động', 'Excel']]]);
  });

  it('interests are called what the CV calls them', () => {
    const { interests } = parse('Sở thích', 'Bơi lội, Đọc sách').content;
    assert.deepEqual(interests?.map(({ name, keywords }) => [name, keywords]), [['Sở thích', ['Bơi lội', 'Đọc sách']]]);
  });

  it('no English word that the text does not have', () => {
    const { content } = parse('Kinh nghiệm', 'Sao Mai\n2019 - 2021\n\nHọc vấn\nHoa Phượng\n2012 - 2016\n\nKỹ năng\nExcel\n\nNgười tham chiếu\nTrần Văn Bách');
    const texts: string[] = [];
    JSON.stringify(content, (key, value) => (typeof value === 'string' && key !== 'id' && key !== 'category' ? (texts.push(value), value) : value));
    assert.deepEqual(texts.filter((text) => /degree|role|reference|project|skill/i.test(text)), []);
  });
});

describe('dates on their own line in the other sections', () => {
  it('a project keeps its dates, and is one project', () => {
    const { projects } = parse('Dự án', 'Số hóa hồ sơ\n03/2019 - 06/2019\n• Quét 2.000 trang\nKho trực tuyến\n07/2019 - 12/2019\n• Đếm hàng bằng mã vạch').content;
    assert.deepEqual(projects.map(({ name, description, highlights }) => [name, description, highlights]), [
      ['Số hóa hồ sơ', '03/2019 - 06/2019', ['Quét 2.000 trang']],
      ['Kho trực tuyến', '07/2019 - 12/2019', ['Đếm hàng bằng mã vạch']],
    ]);
  });

  it('a certificate takes the date below it', () => {
    const { certifications } = parse('Chứng chỉ', 'Kế toán trưởng\nViện Đào tạo Sao Mai\n2020\nTOEIC 850\nTrung tâm Gió Biển\nTháng 5/2021').content;
    assert.deepEqual(certifications?.map(({ title, issuer, date }) => [title, issuer, date]), [
      ['Kế toán trưởng', 'Viện Đào tạo Sao Mai', '2020'],
      ['TOEIC 850', 'Trung tâm Gió Biển', 'Tháng 5/2021'],
    ]);
  });
});

it('a Vietnamese town is a place without its marks too', () => {
  for (const town of ['Hue', 'Da Lat', 'Vung Tau', 'Binh Duong', 'Bac Ninh', 'Quang Ninh', 'Huế']) {
    const { content } = parseResumeText(
      `Rowan Pike\nrowan@example.com\nExperience\nJun 2018 – Dec 2020\nData Analyst\nFoxglove Inc., ${town}\n• Cleaned data`
    );
    const [{ company, location }] = content.experience;
    assert.deepEqual([company, location], ['Foxglove Inc.', town]);
  }
});

describe('a remark on a school is no name of the next one', () => {
  const REMARKS = [
    'Tốt nghiệp loại Khá', 'TỐT NGHIỆP LOẠI GIỎI', 'Tot nghiep loai Gioi', 'Tốt nghiệp thủ khoa', 'Tốt nghiệp đúng hạn', 'Xếp loại: Giỏi', 'Xếp loại Khá', 'Loại Giỏi', 'Học bổng toàn phần', 'Đạt học bổng khuyến khích', 'GPA 3.4', 'Điểm trung bình 8.2',
    'Thủ khoa đầu vào', 'Đồ án tốt nghiệp về cầu dây văng', 'Graduated with Honours', 'Graduated with distinction from the Faculty of Law', 'First Class Honours', 'Relevant coursework: Statistics', 'Relevant Coursework', "Dean's List", 'Full Scholarship',
    '卒業論文は橋の設計', '首席卒業', '奨学金を受給', '优秀毕业生', '一等奖学金', '수석 졸업', '장학금 수상',
  ];

  for (const remark of REMARKS) {
    it(remark, () => {
      const school = 'Trường Đại học Bách khoa Sông Hàn\nKỹ sư Xây dựng\n2010 - 2015';
      const below = schoolsOf(`${school}\n${remark}\nTrường THPT Hoa Phượng\n2007 - 2010`);
      assert.deepEqual(below.map((entry) => entry.slice(0, 4)), [
        ['Kỹ sư Xây dựng', 'Trường Đại học Bách khoa Sông Hàn', '2010', '2015'], ['', 'Trường THPT Hoa Phượng', '2007', '2010'],
      ]);
      assert.deepEqual(vanished('Học vấn', `${school}\n${remark.replace(/^(?:GPA|Điểm trung bình)/, '')}`), []);
      // The same with two names over the dates of the next one.
      const two = schoolsOf(`${school}\n${remark}\nCao đẳng Thương mại Lá Xanh\nKế toán\n2007 - 2010`);
      assert.deepEqual(two[1]?.slice(0, 4), ['Kế toán', 'Cao đẳng Thương mại Lá Xanh', '2007', '2010']);
      // And over the dates, in every entry.
      const above = schoolsOf(`Đại học Sông Hàn\nDu lịch\n${remark}\n2010 - 2014\nCao đẳng Thương mại Lá Xanh\nKế toán\n${remark}\n2007 - 2010`);
      assert.deepEqual(above.map((entry) => entry.slice(0, 4)), [['Du lịch', 'Đại học Sông Hàn', '2010', '2014'], ['Kế toán', 'Cao đẳng Thương mại Lá Xanh', '2007', '2010']]);
    });
  }

  it('a school or a degree with such a word stays a name', () => {
    assert.deepEqual(schoolsOf('Tốt nghiệp Đại học Kinh tế Sông Hàn\n2010 - 2014\nTốt nghiệp THPT Hoa Phượng\n2007 - 2010').map(([, name]) => name), ['Tốt nghiệp Đại học Kinh tế Sông Hàn', 'Tốt nghiệp THPT Hoa Phượng']);
    assert.deepEqual(schoolsOf('Graduated from Lakeside University\n2010 - 2014').map(([, name]) => name), ['Graduated from Lakeside University']);
    assert.deepEqual(schoolsOf('Honours Bachelor of Science\nLakeside University\n2010 - 2014').map((entry) => entry.slice(0, 2)), [['Honours Bachelor of Science', 'Lakeside University']]);
  });
});

describe('a job without dates after one with dates', () => {
  const FIRST = 'Kế toán\nCông ty TNHH Gió Biển\n2018 - 2022\n• Báo cáo thuế';
  const names = (body: string) =>
    parse('Kinh nghiệm làm việc', body).content.experience.map((job) => [job.position, job.company, job.startDate, job.highlights]);

  it('is a job when its names have the form of the one before', () => {
    const last = ['Cộng tác viên', 'Trung tâm Anh ngữ Bình Minh', '', ['Dạy kèm']];
    const first = ['Kế toán', 'Công ty TNHH Gió Biển', '2018', ['Báo cáo thuế']];
    assert.deepEqual(names(`${FIRST}\nCộng tác viên\nTrung tâm Anh ngữ Bình Minh\n• Dạy kèm`), [first, last]);
    assert.deepEqual(names(`${FIRST}\nCộng tác viên\nTrung tâm Anh ngữ Bình Minh`), [first, [...last.slice(0, 3), []]]);
    assert.deepEqual(names(`${FIRST}\nCộng tác viên\nTrung tâm Anh ngữ Bình Minh\n• Dạy kèm\nPhục vụ\nNhà hàng Sao Biển\n• Bưng bê`), [first, last, ['Phục vụ', 'Nhà hàng Sao Biển', '', ['Bưng bê']]]);
    // Between two with dates.
    assert.deepEqual(names(`${FIRST}\nCộng tác viên\nTrung tâm Anh ngữ Bình Minh\n• Dạy kèm\nThủ kho\nCông ty CP Hoa Phượng\n2016 - 2018\n• Kiểm kê`), [
      first, last, ['Thủ kho', 'Công ty CP Hoa Phượng', '2016', ['Kiểm kê']],
    ]);
  });

  it('is left with the job above when the sign is not safe', () => {
    for (const rest of ['Trung tâm Anh ngữ Bình Minh\n• Dạy kèm', 'Cộng tác viên\n• Dạy kèm', 'Trung tâm Anh ngữ Bình Minh\nCộng tác viên\n• Dạy kèm', 'Hoa Sen\nVận hành\n• Dạy kèm']) {
      assert.equal(names(`${FIRST}\n${rest}`).length, 1, rest);
      assert.deepEqual(vanished('Kinh nghiệm làm việc', `${FIRST}\n${rest}`), []);
    }
  });
});
