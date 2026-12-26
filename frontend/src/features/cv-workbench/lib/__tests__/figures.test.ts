import assert from 'node:assert/strict';
import test from 'node:test';

import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { INDUSTRY_PRESET_IDS } from '../../../../lib/resume-presets.ts';
import { createStarterCvForIndustry } from '../../../../lib/starter-cv.ts';
import { auditBulletPoint } from '../ats-evaluator.ts';
import { findFigure } from '../figures.ts';
import { SAMPLE_CV_DATA } from '../sample-data.ts';

const without = (lines: string[]) => lines.filter((line) => findFigure(line) === undefined);
const wrong = (lines: string[]) => lines.filter((line) => findFigure(line) !== undefined);

test('no line of the sample or a starter CV that has a digit is said to have no figure', () => {
  const contents = [SAMPLE_CV_DATA.content];
  for (const locale of SUPPORTED_LOCALES) {
    for (const industry of INDUSTRY_PRESET_IDS) contents.push(createStarterCvForIndustry(industry, locale).content);
  }
  const lines = contents
    .flatMap(({ experience, projects, volunteer = [] }) => [...experience, ...projects, ...volunteer])
    .flatMap(({ highlights }) => highlights ?? []);
  assert.deepEqual(without(lines.filter((line) => /\d/.test(line))), []);
});

test('an amount is a figure, whatever is counted', () => {
  assert.deepEqual(
    without([
      'Làm việc với hơn 25 đối tác', 'Led 12 engineers', '3 店舗を担当', '20人のチーム', 'Xử lý 1.200 đơn', 'Giảm 30%', 'Raised $450M',
      'Mentored 6 junior engineers', 'Received 2nd Place Honor', 'Cut load time to 1.2s', 'Grew sales x3', 'Reached top-10',
      'Bán 2000 sản phẩm', 'Served 2,019 guests', 'Took 2019 orders', 'Thu 5 tỷ', 'Mỗi tháng 5 bài viết', 'Mỗi ngày 40 cuộc gọi',
      'Hoàn thành trong 3 tháng', 'Worked 2 years on it', 'Tăng30% doanh thu', 'Sold USD500 a day', 'Saved 40k', 'Đạt IELTS 7.0',
      '管理３０名', '売上２０％増', '３か月で完成', '新入社員を5年間指導', '拜访 40 家客户', '3个月内完成', '매장 5곳을 관리', '3개월 만에 완료',
      '1. Led 5 people', 'In 2023, hired 8 people', 'Python 3 course for 30 students', 'Dùng HTML5 làm 4 trang', 'Rated 4.8/5',
    ]),
    [],
  );
});

test('a number written as a word is a figure where the language does that', () => {
  assert.deepEqual(
    without([
      'Quản lý ba chi nhánh', 'Phụ trách năm cửa hàng', 'Dẫn dắt hai nhóm', 'Tiếp hàng trăm khách', 'Doanh thu chục tỷ đồng',
      'Led two teams', 'Taught twenty students', 'Served hundreds of guests', 'Doubled the revenue', 'A dozen events',
      '三店舗を担当', '数百社に提案', '売上が倍増', '管理两个团队', '带领十人小组', '走访数百家门店', '業績翻倍', '두 팀을 이끌었다', '세 개 매장 관리', '매출을 두 배로', '수백 명 응대',
    ]),
    [],
  );
});

test('a multiple or a fraction in words is a figure', () => {
  assert.deepEqual(
    without([
      'Doanh thu tăng gấp ba', 'Tăng doanh số gấp đôi', 'Tăng lượng khách lên gấp rưỡi', 'Nhân đôi số khách quen', 'Giảm một nửa thời gian xử lý',
      'Giảm một phần ba chi phí', 'Cắt hai phần ba giấy tờ', 'Giúp nửa lớp đạt điểm giỏi', 'Hơn nửa khách quay lại', 'Xong sau một tháng rưỡi',
      'Cut costs by half', 'Cut the wait in half', 'Beat target by a third', 'Cut errors by a quarter', 'Reduced churn by one third',
      'Raised output twofold', 'Grew threefold', 'Achieved a ten-fold increase', 'Cut a third of the costs', 'Doubles sales', 'Sold twice the target', 'Won half of the bids',
      '成本降低一半', '成本降低三分之一', '客户增长两倍', '销量增长一倍', '错误减少百分之三十', '超过半数客户续约', '半年内完成', '客户数量翻两番', '業績成長兩倍', '縮短一半時間',
      '売上を半分に', 'コストを3分の1に削減', 'コストを三分の一に削減', '売上が2倍', '売上が倍に', '半年で黒字化', '過半数が継続',
      '비용을 절반으로 줄임', '비용을 3분의 1로 줄임', '비용을 삼분의 일로 줄임', '매출이 두배로 늘었다', '매출 세 배 이상 성장', '처리 시간을 반으로 단축', '매출이 배로 늘었다', '매출을 갑절로 키움', '반년 만에 완료',
    ]),
    [],
  );
  assert.deepEqual(
    wrong([
      'Xử lý việc gấp cho khách', 'Nửa cuối năm làm trưởng nhóm', 'Trực nửa đêm', 'Làm một phần của dự án', 'Hỗ trợ thêm nữa', 'Đôi khi hỗ trợ kho',
      'Audited by a third party', 'Built scaffolding', 'Double-checked invoices', 'In the second half joined sales', 'Reported each quarter', 'Halfway house support',
      '下半年加入公司', '上半年负责采购', '加倍努力', '下半期を担当', '倍率を調べた', '十分に説明した', '상반기 채용 담당', '배로 화물 운송', '반장으로 활동', '수배 업무',
    ]),
    [],
  );
});

test('years, dates, versions, names, phone numbers and list numbers are not figures', () => {
  assert.deepEqual(
    wrong([
      'Vào làm năm 2023', 'Trưởng nhóm 2019-2021', 'Trưởng nhóm 2019 – nay', 'Tháng 3/2020 vào làm', 'Từ tháng 5 làm trưởng nhóm',
      'Bắt đầu ngày 15/04/2021', 'In 2023 joined sales', 'Joined in March 2020', 'Since 2020 at the front desk', 'From 2019 to 2021',
      'Started 12 March 2020', '03/2020 - 05/2022', '2023年に入社', '2021年4月入社', '４月に入社', '令和5年に入社', '2020年加入公司', '3月入职',
      '2022년 입사', '3월에 입사', '第3四半期を担当', 'Q3 2023 planning', '熟悉Vue3开发', '使用Python 3编写脚本',
      'Wrote scripts in Python 3', 'Built Web 2.0 sites', 'Audited ISO 9001', 'Coded in HTML5', 'Managed Microsoft 365', 'Support 24/7',
      'Windows 10 rollout', 'Set up GA4 and S3', 'B2B sales', 'Công nghiệp 4.0', 'Dùng C++20 và .NET 8', 'During COVID-19', 'Designed 3D models', 'Passed JLPT N2',
      'Gọi 0909 123 456', 'Call +84 909 123 456', 'Call (555) 019-2834', '1. Led the team', '2) Wrote reports', '① 接客を担当', 'See https://a.vn/12',
    ]),
    [],
  );
});

test('words that only look like numbers are not figures', () => {
  assert.deepEqual(
    wrong([
      '両方の店舗を担当', 'Trong năm đầu làm trợ lý', 'Họp vào thứ hai', 'Cải thiện tỷ lệ chuyển đổi', 'Bắt đầu từ tháng ba', 'Làm cho cả hai bên',
      'One of the founders', 'Handled both shops', 'Six Sigma training', 'Set up two-factor login', 'Often helped guests',
      '一般事務を担当', '四半期の報告', '百貨店で接客', '十分沟通需求', '第三者との調整', '모두 개발했다', '세대 교체를 이끎', '사건을 조사',
    ]),
    [],
  );
});

test('the audit uses it, and shows the figure it found', () => {
  const audit = auditBulletPoint('Quản lý hiệu suất cho hơn 25 đối tác');
  assert.equal(audit.hasMetric, true);
  assert.equal(audit.matchedMetric, '25');
  assert.equal(auditBulletPoint('Wrote scripts in Python 3').hasMetric, false);
  assert.equal(findFigure('错误减少百分之三十'), '百分之三十');
  assert.equal(auditBulletPoint('Raised $450M').matchedMetric, '$450M');
});
