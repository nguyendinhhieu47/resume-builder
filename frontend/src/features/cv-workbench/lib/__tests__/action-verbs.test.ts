import assert from 'node:assert/strict';
import test from 'node:test';

import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { INDUSTRY_PRESET_IDS } from '../../../../lib/resume-presets.ts';
import { createStarterCvForIndustry } from '../../../../lib/starter-cv.ts';
import { saysAction } from '../action-verbs.ts';
import { SAMPLE_CV_DATA } from '../sample-data.ts';

const weakOf = (lines: string[]) => lines.filter((line) => !saysAction(line));
const bulletsOf = ({ experience, projects, volunteer = [] }: typeof SAMPLE_CV_DATA.content) =>
  [...experience, ...projects, ...volunteer].flatMap(({ highlights }) => highlights ?? []);

test('no line of the sample CV or of a starter CV in any language is accused', () => {
  const lines = bulletsOf(SAMPLE_CV_DATA.content);
  for (const locale of SUPPORTED_LOCALES) {
    for (const industry of INDUSTRY_PRESET_IDS) lines.push(...bulletsOf(createStarterCvForIndustry(industry, locale).content));
  }
  assert.ok(lines.length > 80);
  assert.deepEqual(weakOf(lines), []);
});

test('English: past, present, irregular, hyphenated, after an adverb, a pronoun or an opening clause', () => {
  assert.deepEqual(
    weakOf([
      'Managed a budget', 'Created a guide', 'Improved uptime', 'Delivered on time', 'Coordinated events',
      'Analyzed data', 'Analysed data', 'Organized talks', 'Trained staff', 'Wrote the manual', 'Won two awards',
      'Taught maths', 'Ran the shop', 'Oversaw audits', 'Co-authored a paper', 'Co-led the project', 'Re-engineered it',
      'Hand-built the shelves', 'Successfully led a team', 'Successfully and quickly solved issues', 'I built the site',
      '• Sold 40 cars', '“Drove” sales', 'Lead a team of five', 'Manages the store', 'Running the front desk',
      'Planning events', 'In 2023, taught two classes', 'As team lead, coached five people', 'Adopted by three teams',
    ]),
    [],
  );
});

test('English: a line that says no action is still found', () => {
  const weak = [
    'Responsible for daily reports', 'Experience with Excel', 'Strong communication skills', 'Part of the sales team',
    'Experienced accountant', 'Skilled in Photoshop', 'Based in Hanoi', 'Need for speed', 'Daily cash handling',
  ];
  assert.deepEqual(weakOf(weak), weak);
});

test('Vietnamese: common verbs, also after words such as "đã" and "trực tiếp"', () => {
  assert.deepEqual(
    weakOf([
      'Phụ trách sổ sách', 'Hỗ trợ khách hàng', 'Soạn thảo hợp đồng', 'Tư vấn sản phẩm', 'Rút ngắn thời gian giao',
      'Lập báo cáo thuế', 'Đã viết tài liệu', 'Trực tiếp dạy 3 lớp', 'Tổ chức sự kiện', 'Chăm sóc 40 khách hàng',
      'Bán 200 sản phẩm', 'Tham gia dự án', 'Kiểm tra chất lượng', 'Đạt giải nhì', 'Đề xuất quy trình mới',
      'Phụ trách sổ sách'.normalize('NFD'),
    ]),
    [],
  );
  const weak = ['Nhân viên kho', 'Kỹ năng giao tiếp tốt', 'Chịu trách nhiệm về sổ sách'];
  assert.deepEqual(weakOf(weak), weak);
});

test('Japanese, Korean and Chinese: the verb may end the line', () => {
  assert.deepEqual(
    weakOf([
      '新人5名の研修を行った', '月次レポートを作成', '売上を20%伸ばしました。', '顧客対応を実施', '論文を発表。', '店舗を運営している',
      '신입 사원 5명을 교육', '매출을 20% 늘렸습니다.', '월간 보고서를 작성함', '고객 문의에 대응했다', '논문을 발표하였습니다', '행사를 진행하며 예산을 조정',
      '每月撰写报告', '成功签订 20 份合同', '獨立處理客戶投訴', '为新员工培训 5 次，编写手册', '協助財務報表編製', '带领 5 人团队',
    ]),
    [],
  );
  const weak = [
    '英語が話せます', '営業部所属', 'コミュニケーション能力あり', 'チームリーダーでした',
    '영업팀 소속', '성실한 태도와 책임감', '팀장이었습니다', '운전면허 있습니다',
    '良好的沟通能力', '熟悉办公软件', '財務部職員', '三年工作经验',
  ];
  assert.deepEqual(weakOf(weak), weak);
});

test('a skill, a quality or a post is no action because a verb is in its name', () => {
  const weak = [
    'Kỹ năng thuyết trình', 'Kỹ năng giải quyết vấn đề', 'Khả năng phân tích tốt', 'Kinh nghiệm quản lý', 'Kỹ năng quản lý thời gian',
    'Kiến thức kiểm thử phần mềm', 'Có kinh nghiệm bán hàng và chăm sóc khách hàng', 'Nhân viên chăm sóc khách hàng', 'Trưởng phòng phát triển kinh doanh',
    'Kinh nghiệm quản lý 1,200 nhân viên', 'Thành thạo Word, Excel', 'Nhân viên thiết kế, 2019-2021', 'Chăm chỉ, chịu khó', 'Cẩn thận, tỉ mỉ', 'Có trách nhiệm trong công việc',
    '具备项目管理经验', '具有良好的管理能力', '熟悉管理软件，Excel', '三年项目管理经验', '具備專案管理經驗',
    '管理経験あり', 'システム開発の経験があります', 'マネジメント能力', '관리 능력 우수', '운영 경험 보유', '서비스 기획 및 운영 경험',
  ];
  assert.deepEqual(weakOf(weak), weak);
});

test('after such an opening, what follows the first comma or colon is judged', () => {
  assert.deepEqual(
    weakOf([
      'Nhân viên lễ tân: đón khách, trả lời điện thoại', 'Trưởng phòng nhân sự, tuyển 40 người', 'Nhân viên kho: nhập hàng, xuất hàng',
      'Trưởng nhóm kinh doanh, ký hợp đồng với chuỗi siêu thị', 'Kinh nghiệm: quản lý 5 người', 'Nhân viên thu ngân, thu chi 30 ca',
      'Nhân viên bán hàng phụ trách khu A', 'Thực tập sinh marketing – viết bài', 'Chịu trách nhiệm tuyển dụng và đào tạo', 'Nhiệt tình hỗ trợ khách hàng', 'Cẩn thận kiểm tra hàng hóa',
      '具有5年护理经验，负责重症病房', '精通Java，开发了3个系统', '熟悉业务后独立带队,修订了操作手册', '管理12名职员', '团队合作完成 3 个项目', '英语教学 30 名学生',
      '英語教育の企画', '英語を使った接客', 'チームを管理した経験', '新規事業の企画、店舗管理の経験', '開発担当でした', '매장을 운영한 경험', '매출 20% 향상, 매장 운영 경험',
    ]),
    [],
  );
});

test('ordinary lines of many trades, most with a verb no list here has', () => {
  const lines = [
    'Partnered with sales', 'Served 200 guests daily', 'Earned a certificate', 'Rebuilt the site',
    'Upsold premium plans', 'Assisted nurses', 'Successfully onboarded 30 hires', 'Mentoring interns',
    'Pitched to investors', 'Typed letters', 'Interned at Shell', 'Made coffee', 'Won 1st prize',
    'Proofread 40 articles', 'Swam for the national team', 'Learned Go', 'Input data', 'Undertaking audits',
    'Debugging firmware', 'A/B tested landing pages', 'Gave talks', 'Hoạch định ngân sách',
    'Kết nối nhà cung cấp', 'Tuyển dụng 20 nhân sự', 'Được giao phụ trách 5 cửa hàng', 'Chỉnh sửa video',
    'Phục vụ 100 khách mỗi ngày', 'Giao tiếp với khách nước ngoài', 'Phỏng vấn ứng viên',
    'Tiếp cận 2 triệu người dùng', 'Dẫn chương trình', 'Góp phần tăng doanh thu', 'Nhận giải thưởng sinh viên',
    'Quét dọn', 'Đại diện công ty đàm phán', 'Vượt chỉ tiêu 15%', 'Ứng dụng AI vào quy trình',
    'Thu thập dữ liệu', 'Lưu trữ hồ sơ', 'Vệ sinh máy móc', '撰写新闻稿 30 篇', '负责日常运营', '收集并整理数据', '获奖三次', '对接供应商',
    '使用 React 重写前端', '完成销售目标', '調查市場需求', '新規顧客を20社開拓', 'データ入力', '売上目標を達成', '3か国語に翻訳', '後輩を指導した', '毎月の経理処理',
    'イベントを企画・運営', 'コストを半減', '팀을 이끌었다', '상품을 진열', '자료 조사 및 정리', '발표 자료를 만들었습니다', '행사를 기획하고 운영',
    'Backend: wrote the billing service', 'Scheduled shifts for 14 people', 'Packed orders',
    'Volunteered at a shelter', 'Swept floors', 'Grew followers to 10k', 'Assist patients with meals',
    'Answer phones', 'Interpreted for refugees', 'Chair the student union', 'Brainstormed ideas',
    'Drafting contracts', 'During the pandemic, set up remote classes', 'Co-founded a startup',
    'Onboarded vendors', 'Khảo sát thị trường', 'Bốc xếp hàng', 'Tiếp thị sản phẩm mới', 'Chuyển ngữ tài liệu',
    'Tìm kiếm khách hàng mới', 'Kiểm kê kho', 'Phiên dịch hội nghị', 'Chỉ đạo đội 10 người',
    'Bảo vệ luận văn loại giỏi', 'Trực tổng đài', 'Thuyết phục nhà đầu tư', 'Giữ chân 90% khách hàng',
    'Công chứng hồ sơ', 'Tạo báo cáo tự động', 'Chăm bón cây', '跟踪项目进度', '录入数据', '带教实习生', '引进新设备', '售出 300 件商品',
    '解答客户疑问', '排查线上故障', '参赛并获得一等奖', '回覆客訴', 'レジ対応', '新商品の企画', '全国大会で優勝', '毎週ブログを更新', '留学生のサポート', 'クレーム対応',
    '部員をまとめる', '月間MVPに選出', '신규 고객 30명 유치', '동아리 창립', '매출 20% 상승', '아이들을 가르침', '사이트 제작', '영상 편집', '서버 장애 복구',
  ];
  assert.deepEqual(weakOf(lines), []);
});

test('a language not covered here is never accused', () => {
  assert.deepEqual(weakOf(['Géré une équipe de cinq', 'Руководил отделом', 'ดูแลลูกค้า']), []);
});
