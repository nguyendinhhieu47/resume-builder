import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseResumeText } from '../parse-text.ts';
import type { SectionKind } from '../section-aliases.ts';
import { detectHeading } from '../section-headings.ts';

const parse = (text: string) => parseResumeText(text, { sourceFormat: 'pdf' });
const TOP = 'Lê Minh Khuê\nKế toán\nkhue.le@example.com';

describe('headings that people write themselves', () => {
  const KNOWN: Record<SectionKind, string[]> = {
    contact: ['Thông tin cá nhân', 'LIÊN HỆ', 'Contact', 'Personal Information', '联系方式', '聯絡方式', '連絡先', '연락처', '인적사항'],
    summary: ['Giới thiệu về bản thân', 'Career Summary', 'About Me', '自我介绍', '自己紹介', '자기 소개'],
    objective: ['MỤC TIÊU NGHỀ NGHIỆP', 'Định hướng nghề nghiệp', 'Career Goals', '求職意向', '지원 동기'],
    experience: [
      'KINH NGHIỆM LÀM VIỆC', 'Kinh nghiem lam viec', 'KINH NGHIEM', '2. Kinh nghiệm làm việc:', 'II. KINH NGHIỆM', '■ 職務経歴', '【職歴】', '★ Work Experience ★',
      'Relevant Experience', 'Work History', 'K I N H  N G H I Ệ M', 'Quá trình làm việc', '工作经历：', '實習經歷', '職務経歴詳細', '경력 사항', '경력사항', '— Experience —',
    ],
    education: ['Trình độ học vấn', 'HOC VAN', 'Quá trình học tập', 'Education and Training', '教育经历', '學歷', '学歴', '학력 사항'],
    skills: ['Kỹ năng', 'Kĩ năng', 'KỸ NĂNG MỀM', 'Skills & Tools', 'Professional Skills', '技能特长', '活かせる経験・知識・技術', '보유 기술', '기술 스택'],
    projects: ['Dự án đã tham gia', 'Projects', 'Selected Projects', '项目经历', '專案經驗', 'プロジェクト経験', '프로젝트 경험'],
    languages: ['Ngoại ngữ', 'Languages', '外语能力', '語学スキル', '외국어 능력'],
    certifications: ['Chứng chỉ', 'Khóa học', 'Courses', 'Licenses and Certifications', '资格证书', '保有資格', '자격증'],
    awards: ['Giải thưởng', 'Khen thưởng', 'Honours and Awards', '所获奖项', '表彰', '수상 경력'],
    volunteer: ['Hoạt động', 'Hoạt động ngoại khóa', 'Activities', '社团活动', '課外活動', '대외 활동'],
    interests: ['Sở thích', 'So thich', 'Hobbies and Interests', '兴趣', '趣味・特技', '취미/특기'],
    references: ['Người tham khảo', 'Referees', '推薦人', '추천인'],
  };
  for (const [kind, lines] of Object.entries(KNOWN)) {
    it(kind, () => {
      assert.deepEqual(lines.map((line) => [line, detectHeading(line)]), lines.map((line) => [line, kind]));
    });
  }

  it('a sentence is no heading, bold or not', () => {
    for (const line of [
      '**Kinh nghiệm làm việc tại công ty lớn giúp tôi trưởng thành**', '**Có nhiều kinh nghiệm**', 'Kinh nghiệm.', 'Skills, tools and languages I use every day',
      'Experience with Go', 'Kỹ năng giao tiếp tốt', 'Phụ trách dự án', '경력 10년',
    ]) {
      assert.equal(detectHeading(line), null, line);
    }
  });
});

describe('words of a heading inside a job', () => {
  const JOBS = (sub: string) =>
    `Kế toán trưởng\nCông ty Sao Mai\n2021 - nay\n• Lập báo cáo thuế\n${sub}\n• Nhân viên xuất sắc\nKế toán viên\nCông ty Gió Biển\n2018 - 2021\n• Nhập chứng từ`;

  it('"Thành tích:" does not end the jobs when the headings look different', () => {
    for (const [heading, sub] of [['KINH NGHIỆM', 'Thành tích:'], ['Kinh nghiệm', 'Thành tích:'], ['## Kinh nghiệm', 'Dự án'], ['EXPERIENCE', 'Achievements']]) {
      const { experience, awards, projects } = parse(`${TOP}\n${heading}\n${JOBS(sub)}`).content;
      assert.deepEqual(experience.map(({ position }) => position), ['Kế toán trưởng', 'Kế toán viên'], sub);
      assert.ok(experience[0].highlights.includes(sub), sub);
      assert.deepEqual([awards, projects], [[], []]);
    }
  });

  it('nor when each job has one', () => {
    const { experience, awards } = parse(`${TOP}\nKinh nghiệm:\n${JOBS('Thành tích:')}\nThành tích:\n• Giảm sai sót`).content;
    assert.equal(experience.length, 2);
    assert.deepEqual(awards, []);
  });

  it('but a heading that looks like the others is one', () => {
    const { awards } = parse(`${TOP}\nKINH NGHIỆM\n${JOBS('• Lưu trữ')}\nTHÀNH TÍCH\nNhân viên của năm 2022`).content;
    assert.deepEqual(awards?.map(({ title, date }) => [title, date]), [['Nhân viên của năm', '2022']]);
  });
});

describe('headings that nobody knows', () => {
  const JOB = 'KINH NGHIỆM\nKế toán trưởng\nCông ty Sao Mai\n2021 - nay\n• Lập báo cáo thuế';

  it('their lines are not put into the section above: the review step lists them', () => {
    const { content, review } = parse(`${TOP}\n${JOB}\nĐIỀU TỰ HÀO NHẤT\nMở lớp tin học miễn phí cho trẻ em\nHỌC VẤN\nĐại học Sông Hàn\n2014 - 2018`);
    assert.deepEqual(content.experience.map(({ highlights }) => highlights), [['Lập báo cáo thuế']]);
    assert.equal(content.education.length, 1);
    assert.deepEqual(review?.notImported, ['ĐIỀU TỰ HÀO NHẤT', 'Mở lớp tin học miễn phí cho trẻ em']);
  });

  it('in Markdown the level tells: a section is unknown, an entry is an entry', () => {
    const { content, review } = parse(`# Lê Minh Khuê\nkhue.le@example.com\n## Experience\n### Accountant — Bluewater (2019 - 2021)\n- Kept the books\n## Talks\n- Taxes for beginners\n## Skills\n- Excel`);
    assert.deepEqual(content.experience.map(({ position, highlights }) => [position, highlights]), [['Accountant', ['Kept the books']]]);
    assert.deepEqual(review?.notImported, ['Talks', 'Taxes for beginners']);
    assert.deepEqual(content.skills.map(({ keywords }) => keywords), [['Excel']]);
  });

  it('a known word inside decides, where the line is a heading for certain', () => {
    const { content, review } = parse(`${TOP}\nKINH NGHIỆM GIẢNG DẠY\nGiáo viên\nTrường Tiểu học Hoa Phượng\n2021 - nay\nHỌC VẤN\nĐại học Sông Hàn\n2014 - 2018\nKỸ NĂNG\nExcel`);
    assert.deepEqual(content.experience.map(({ position, company }) => [position, company]), [['Giáo viên', 'Trường Tiểu học Hoa Phượng']]);
    assert.deepEqual(review?.notImported, []);
  });

  it('a company or a title in capitals is no heading', () => {
    const { content } = parse(`${TOP}\nKINH NGHIỆM\nMÂY TRẮNG\nTRƯỞNG CA\n2021 - nay\n• Xếp lịch\nHẠT GIỐNG VÀNG\nTRƯỞNG KHO\n2018 - 2021\n• Đếm hàng\nHỌC VẤN\nĐẠI HỌC SÔNG HÀN\n2014 - 2018\nKỸ NĂNG\nEXCEL`);
    assert.deepEqual(content.experience.map(({ position, company }) => [position, company]), [['TRƯỞNG CA', 'MÂY TRẮNG'], ['TRƯỞNG KHO', 'HẠT GIỐNG VÀNG']]);
    assert.equal(content.education[0].institution, 'ĐẠI HỌC SÔNG HÀN');
    assert.deepEqual(content.skills[0].keywords, ['EXCEL']);
  });
});

describe('the top of the CV', () => {
  it('fields with their names, under a heading of their own', () => {
    const { content, review } = parse(
      'SƠ YẾU LÝ LỊCH\nTHÔNG TIN CÁ NHÂN\nHọ và tên: Lê Minh Khuê\nNgày sinh: 02/03/1995\nGiới tính: Nữ\nĐịa chỉ: 12 Phố Hoa, Đà Nẵng\nSĐT: 0900 000 001\nEmail: khue.le@example.com\nTình trạng hôn nhân: Độc thân\nKỸ NĂNG\nExcel'
    );
    const { fullName, title, email, phone, location, dateOfBirth, gender } = content.personalInfo;
    assert.deepEqual([fullName, title, email, phone, location, dateOfBirth, gender],
      ['Lê Minh Khuê', '', 'khue.le@example.com', '0900 000 001', '12 Phố Hoa, Đà Nẵng', '02/03/1995', 'female']);
    assert.deepEqual(review?.notImported, ['Tình trạng hôn nhân: Độc thân']);
  });

  it('a label is no town, and contact lines may stand after other sections', () => {
    const { content } = parse('Lê Minh Khuê\nKế toán\nKỸ NĂNG\nExcel\nLIÊN HỆ\nEmail: khue.le@example.com\nĐiện thoại: 0900 000 001');
    const { fullName, title, email, phone, location } = content.personalInfo;
    assert.deepEqual([fullName, title, email, phone, location], ['Lê Minh Khuê', 'Kế toán', 'khue.le@example.com', '0900 000 001', undefined]);
    assert.deepEqual(content.skills[0].keywords, ['Excel']);
  });

  it('the contact line that EzCV prints', () => {
    const { content, review } = parse('Lê Minh Khuê\nkhue.le@example.com · 02/03/1995 · Nữ · Đà Nẵng\nKỸ NĂNG\nExcel');
    const { dateOfBirth, gender, location } = content.personalInfo;
    assert.deepEqual([dateOfBirth, gender, location], ['02/03/1995', 'female', 'Đà Nẵng']);
    assert.deepEqual(review?.notImported, []);
  });

  it('a month alone on a line is no page number', () => {
    const { content } = parse(`${TOP}\nCHỨNG CHỈ\nKế toán trưởng\nViện Đào tạo Hoa Phượng\n05/2018`);
    assert.equal(content.certifications?.[0].date, '05/2018');
  });

  it('a town and a title beside the contact', () => {
    for (const top of ['khue.le@example.com\nĐà Nẵng\nKế toán trưởng', 'khue.le@example.com\nKế toán trưởng  0900 000 001\nĐà Nẵng']) {
      const { title, location } = parse(`Lê Minh Khuê\n${top}\nKỸ NĂNG\nExcel`).content.personalInfo;
      assert.deepEqual([title, location], ['Kế toán trưởng', 'Đà Nẵng'], top);
    }
  });

  it('what has no field is listed, not dropped', () => {
    const { review } = parse(`Lê Minh Khuê\nKế toán\nkhue.le@example.com | Đà Nẵng | Có bằng lái B2 | khue.phu@example.com\nTÓM TẮT\nMười năm làm kế toán.`);
    assert.deepEqual(review?.notImported, ['Có bằng lái B2', 'khue.phu@example.com']);
  });
});

it('every word of a whole CV is in the CV made from it, or on the list of the review step', () => {
  const source = `Lê Minh Khuê
Kế toán tổng hợp
khue.le@example.com | 0900 000 001 | Đà Nẵng | https://khue.example.com | https://blog.example.org
Thích việc có số liệu rõ ràng
1. GIỚI THIỆU BẢN THÂN
Mười năm làm kế toán cho doanh nghiệp sản xuất.
2. KINH NGHIỆM LÀM VIỆC
Công ty Cổ phần Sao Mai, Đà Nẵng
Kế toán trưởng
03/2019 - 12/2023
Phụ trách sáu nhân viên
• Rút ngắn thời gian quyết toán từ 12 ngày xuống 5 ngày
Thành tích:
• Nhân viên của năm
Kế toán viên
06/2016 - 02/2019
Cửa hàng Lá Xanh
Phụ kho
2015
3. HỌC VẤN
Trường Đại học Sông Hàn
Cử nhân Kế toán
2012 - 2016
GPA: 3.4/4
Học bổng hai năm
4. ĐIỀU TÔI TIN
Số liệu đúng thì quyết định đúng
5. CHỨNG CHỈ
Kế toán trưởng
Viện Đào tạo Hoa Phượng
05/2018
6. DỰ ÁN
Chuyển đổi sổ sách
01/2020 - 06/2020
Công nghệ: MISA, Excel
7. KỸ NĂNG
Phần mềm: MISA, Excel
Đàm phán, Lập kế hoạch
8. SỞ THÍCH
Bơi lội`;
  const { content, review } = parse(source);
  const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const kept = new Set(words(JSON.stringify(content, (key, value) => (key === 'id' ? undefined : value)) + review?.notImported.join(' ')));
  // The headings and the names of fields are said by the sections and fields themselves.
  const body = source.replace(/^\d\. .*$/gmu, (line) => (line.includes('ĐIỀU TÔI TIN') ? line.slice(3) : '')).replace(/Công nghệ:|GPA:/g, '');
  assert.deepEqual(words(body).filter((word) => !kept.has(word)), []);
  assert.deepEqual(content.experience.map(({ position, company }) => [position, company]),
    [['Kế toán trưởng', 'Công ty Cổ phần Sao Mai'], ['Kế toán viên', 'Công ty Cổ phần Sao Mai'], ['Phụ kho', 'Cửa hàng Lá Xanh']]);
});

it('the words for a summary that English CVs use', () => {
  for (const line of ['Professional Profile', 'CAREER PROFILE', 'Profile Summary', 'Career Overview', 'Professional Overview', 'About Myself']) {
    assert.equal(detectHeading(line), 'summary', line);
  }
});
