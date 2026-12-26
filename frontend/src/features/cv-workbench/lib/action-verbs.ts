/**
 * @file action-verbs.ts
 * @description Whether a line of a CV says what the person did. It is a guess from the words, made so
 * that a weak line may pass but a good one is hardly ever called weak: in English the verb is looked
 * for where it stands, in the other languages only lines that plainly name a quality, a skill or a
 * post are weak. No list has every verb of a language.
 */

const words = (text: string) => text.trim().split(/\s+/);

/* English ------------------------------------------------------------------------------------- */

/** Past forms without -ed. */
const IRREGULAR_PAST = new Set(
  words(`led built wrote won grew ran drove made taught spoke sold bought brought cut set put held kept
    took gave found began chose became beat met saw sent spent stood rose rebuilt rewrote oversaw undertook
    overcame drew laid lent sought fought caught dealt strove foresaw withdrew upheld redrew outgrew broke
    forecast broadcast cast swept flew rode read understood got did went lit shot sang hit fed bred dug
    hung wove spun swam threw wore sped learnt upsold proofread troubleshot input quit outsold paid bid felt lost left`),
);

/** Verbs that open a line about a current job: `Lead`, `Leads`, `Leading`. */
const BASE_VERBS = new Set(
  words(`lead build write win grow run drive make teach speak sell buy bring cut set hold keep take give
    begin choose meet send oversee draw seek deal act adapt administer advise analyze analyse answer apply arrange
    assemble assess assist audit automate balance capture care carry chair check clean close coach collaborate collect
    communicate compile complete conduct configure consult contribute control convert cook coordinate counsel
    craft create cultivate curate customize debug define deliver demonstrate deploy design develop diagnose
    direct distribute document draft edit educate enable engineer enhance ensure establish evaluate examine
    execute expand facilitate forecast gather generate guide handle help host identify implement improve
    increase initiate inspect install instruct integrate interview introduce investigate launch liaise maintain
    manage market measure mentor migrate model moderate monitor motivate negotiate operate optimize optimise
    order organize organise own partner perform pilot plan prepare present process produce program promote
    propose prototype provide publish raise recommend record recruit reduce refactor repair report represent
    research resolve respond restore restructure review scale schedule secure serve ship simplify solve standardize
    streamline strengthen supervise supply support teach test track train transform translate treat
    troubleshoot tutor pair update validate visualize welcome work
    advocate allocate bake book brief calculate clear compare compose connect decorate detect devise dispatch enforce
    enter estimate explain film fix follow formulate fund grade greet inform inspire interpret issue label log mediate
    nurture obtain pack paint participate photograph play prioritize prioritise procure purchase reach receive
    reconcile register remove renovate replace reply screen select share sort source stock study submit summarize
    tailor tend transfer transport uphold use verify visit volunteer wash
    leverage sketch bid`),
);
/** Worn out by AI writers: the wording check (`lib/writing-rules`) asks for a plainer verb, so none is seen here. */
const CLICHE_VERB = /^(?:spearhead|orchestrat|champion)/;
const DOUBLED = new Set(words('run plan cut set win ship program begin get'));

/** End in -ed and say what somebody is, or are no verbs at all. */
const NOT_VERBS = new Set(words('experienced skilled talented based related unrelated oriented minded need speed seed feed hundred indeed'));

/** End in -ing and name a trade or a quality. */
const NOT_ACTIVITIES = new Set(
  words(`accounting advertising banking being building catering engineering evening including interesting marketing
    morning nursing nothing outstanding programming something spring string willing during according`),
);

/** May stand before the verb; so may any word in -ly. The `a` and `b` are those of "A/B tested". */
const BEFORE_VERB = new Set(words('i we have has had also then later now was were been and a b'));
/** "Weekly reports" is a noun; "Weekly ran the meeting" is not. */
const PERIODS = new Set(words('daily weekly monthly quarterly yearly hourly'));
const OPENS_CLAUSE = /^(?:in|as|with|during|by|using|while|after|at|on|for|from|to|through|within|over|under)\b[^,]*,/i;
const LABEL = /^[^:]{1,40}:\s/;

function isBaseVerb(word: string): boolean {
  if (BASE_VERBS.has(word)) return true;
  if (word.endsWith('s')) {
    return [word.slice(0, -1), word.slice(0, -2), `${word.slice(0, -3)}y`].some((base) => BASE_VERBS.has(base));
  }
  if (!word.endsWith('ing')) return false;
  const stem = word.slice(0, -3);
  return BASE_VERBS.has(stem) || BASE_VERBS.has(`${stem}e`) || DOUBLED.has(stem.slice(0, -1));
}

function isPast(word: string): boolean {
  // `co-led`, `re-engineered`, `hand-built`
  const last = word.slice(word.lastIndexOf('-') + 1);
  if (NOT_VERBS.has(last)) return false;
  return (last.length > 3 && last.endsWith('ed')) || /[’']d$/.test(last) || IRREGULAR_PAST.has(last);
}

function opensWithVerb(line: string): boolean {
  const found = line.match(/[a-z]+(?:[-’'][a-z]+)*/gi)?.map((word) => word.toLowerCase()) ?? [];
  const at = found.findIndex((word) => !BEFORE_VERB.has(word) && !word.endsWith('ly'));
  if (at < 0) return false;
  const word = found[at];
  if (CLICHE_VERB.test(word)) return false;
  if (isPast(word)) return true;
  if (found.slice(0, at).some((before) => PERIODS.has(before))) return false;
  // `re-engineering`, but not `hard-working`
  const isActivity = /^(?:(?:co|re|pre|cross)-)?[a-z]{3,}ing$/.test(word) && !NOT_ACTIVITIES.has(word);
  return isActivity || isBaseVerb(word);
}

const OTHER_LETTER = /(?![a-z])\p{L}/iu;

/* Vietnamese, Chinese, Japanese and Korean ---------------------------------------------------- */

/** Opens with a skill, a knowledge or a post. A verb in its name says nothing: "Kỹ năng thuyết trình". */
const NAMING_OPENINGS = [
  new RegExp(
    '^(?:(?:có|rất|luôn)\\s+)?(?:kỹ năng|kĩ năng|kinh nghiệm|khả năng|năng lực|kiến thức|hiểu biết|am hiểu|thành thạo|thông thạo|' +
      'nhân viên|thực tập sinh|cộng tác viên|thành viên|trưởng nhóm|trưởng phòng|phó phòng|tinh thần|' +
      'tiếng (?:anh|nhật|hàn|trung|pháp|đức)|môi trường|vị trí|đam mê|yêu thích)(?!\\p{L})',
    'u',
  ),
  /^(?:良好|较强|較強|很强|很強|极强|極強|优秀的|優秀的|出色的|丰富的|豐富的|具备|具備|具有|拥有|擁有|熟悉|精通|熟练|熟練|性格|热爱|熱愛|责任心|責任心|团队精神|團隊精神|工作认真|工作認真)/u,
  /^(?:(?:英语|英語|日语|日語)(?=[\s\p{P}\d]|$|流利|良好|精通|熟|が話せ|ができ|能力|水平|口语|口語|[四六]级|[四六]級)|(?:团队合作|團隊合作)(?=\p{P}|$|精神|能力|意识|意識))/u,
  /^[\d一二三四五六七八九十]+\s*年[^，,]*(?:经验|經驗)[。.]?$/u,
];
/** Opens with a duty or a manner, which a verb may follow: "Chịu trách nhiệm tuyển dụng". */
const DUTY_OPENING = new RegExp(
  '^(?:(?:có|rất|luôn)\\s+)?(?:(?:chịu trách nhiệm|trách nhiệm|công việc|nhiệm vụ|chăm chỉ|cẩn thận|trung thực|nhiệt tình|năng động|' +
    'hòa đồng|hoà đồng|ham học hỏi|chịu khó|chịu được áp lực)(?!\\p{L})|(?:tỉ mỉ|tỷ mỉ|nhanh nhẹn|vui vẻ|thật thà|kiên nhẫn)(?=\\s*(?:\\p{P}|$)))',
  'u',
);
/** Ends with a skill or a quality: "管理経験あり". */
const NAMING_ENDINGS = [
  /(?:能力|経験|スキル|知識)(?:あり|有り|がある|があります|が豊富)?[。.]?$/u,
  /(?:경험|능력|역량|태도|책임감|성격|보유)(?:이|가)?\s*(?:있음|풍부|뛰어남|강함|우수|보유)?[.]?$/u,
];
/** Ends with what somebody was or belonged to, which may be told of a duty: "開発担当でした". */
const STATE_ENDINGS = [
  /^[^，,、\s]{1,8}(?:职员|職員)$/u,
  /(?:です|でした|だった|であった|所属|在籍|が得意|感がある)[。.]?$/u,
  /(?:소속(?:이|가)?|입니다|있습니다|이었습니다|(?<![하줄늘높보붙모기들끼])였습니다)[.]?$/u,
];

/** Verbs that make up for a duty or a state. */
const VI_VERBS = `
  xây dựng, thiết kế, phát triển, triển khai, tối ưu, lãnh đạo, dẫn dắt, quản lý, điều phối, cải thiện,
  tăng trưởng, giảm thiểu, tiết kiệm, tự động hóa, tự động hoá, chuyển đổi, tạo ra, đạt được, vận hành,
  nghiên cứu, phân tích, đào tạo, hướng dẫn, thương lượng, mở rộng, khởi xướng, phụ trách, hỗ trợ, soạn thảo,
  tư vấn, rút ngắn, tổ chức, chăm sóc, đề xuất, kiểm tra, kiểm soát, giám sát, theo dõi, thực hiện, đảm nhiệm,
  đảm nhận, đàm phán, thuyết trình, biên soạn, biên tập, giảng dạy, cố vấn, huấn luyện, tuyển chọn, xử lý,
  giải quyết, cải tiến, nâng cao, nâng cấp, tích hợp, lập trình, kiểm thử, bảo trì, sửa chữa, lắp đặt,
  sản xuất, sáng lập, thành lập, ra mắt, quảng bá, tiếp thị, khảo sát, đánh giá, tổng hợp, báo cáo,
  lên kế hoạch, lập kế hoạch, hoạch định, phối hợp, tham gia, đóng góp, chủ trì, điều hành, thẩm định, kê khai,
  đối chiếu, quyết toán, chuẩn hóa, chuẩn hoá, số hóa, số hoá, thu hút, thúc đẩy, duy trì, bảo đảm, đảm bảo,
  hoàn thành, hoàn thiện, cung cấp, tiếp nhận, tiếp đón, giới thiệu, xuất bản, công bố, điều trị, chẩn đoán`
  .trim()
  .split(/\s*,\s*/);
const CJK_VERBS = words(`
  主导 主導 负责 負責 设计 設計 开发 開發 构建 構建 搭建 优化 優化 提升 推动 推動 实施 實施 上线 上線 策划 策劃 统筹 統籌 协调 協調 管理 领导 領導 重构 重構 降低 节省 節省 实现 實現
  完成 建立 拓展 制定 组织 組織 撰写 撰寫 编写 編寫 改进 改進 改善 创建 創建 创立 創立 引入 导入 導入 带领 帶領 指导 指導 协助 協助 参与 參與 解决 解決 缩短 縮短 减少 減少 增加 提高
  扩大 擴大 部署 整合 迁移 遷移 谈判 談判 签订 簽訂 获得 獲得 荣获 榮獲 达成 達成 担任 擔任 发表 發表 讲授 講授 辅导 輔導 跟进 跟進 审核 審核 编制 編制 編製 主持 牵头 牽頭 交付 发布
  發布 设立 設立 开拓 開拓 筹办 籌辦 完善 推出 打造 落地 落实 落實 推广 推廣 担当 開発 構築 推進 最適化 運用 統括 立ち上げ 自動化 削減 向上 実現 刷新 リード マネジメント 企画 提案 折衝
  育成 주도 설계 개발 구축 개선 최적화 운영 관리 총괄 리드 기획 달성 절감 향상 자동화 도입 확장 협업 이끌 구현 배포 분석 런칭`);
const VERB = new RegExp(`(?<!\\p{L})(?:${VI_VERBS.join('|')})(?!\\p{L})|${CJK_VERBS.join('|')}`, 'u');
/** What を or 을/를 marks is the object of a verb. */
const OBJECT = /を|[가-힣][을를]\s/u;

/** Where the name of a skill or a post ends. The comma of "1,200" is no break. */
const BREAK = /[:：，、;；]|,(?!\d)|\s[-–—]\s|\s(?=(?:phụ trách|đảm nhiệm|đảm nhận)(?!\p{L}))/iu;

/** `line` keeps its capitals: in what follows a break, "Word, Excel" are names. */
function saysActionInOther(line: string): boolean {
  const lower = line.toLowerCase();
  if (OBJECT.test(lower)) return true;
  if (NAMING_OPENINGS.some((weak) => weak.test(lower))) {
    const at = BREAK.exec(line);
    const rest = at ? line.slice(at.index + at[0].length).replace(/^[^\p{L}\p{N}]+/u, '') : '';
    return OTHER_LETTER.test(rest) ? saysActionInOther(rest) : /(?<!\p{L})\p{Ll}/u.test(rest);
  }
  if (NAMING_ENDINGS.some((weak) => weak.test(lower))) return VERB.test(lower.slice(0, Math.max(0, lower.search(/[,，、][^,，、]*$/))));
  return ![DUTY_OPENING, ...STATE_ENDINGS].some((weak) => weak.test(lower)) || VERB.test(lower);
}

/** Whether the line says what the person did, as far as the words tell. */
export function saysAction(text: string): boolean {
  // Without a bullet sign or a quotation mark in front
  const line = text.normalize('NFC').trim().replace(/^[^\p{L}\p{N}]+/u, '');
  if (OTHER_LETTER.test(line)) return saysActionInOther(line);
  // The line itself, then what follows "In 2023," or "Frontend:"
  return [line, ...[OPENS_CLAUSE, LABEL].map((open) => line.replace(open, ''))].some(opensWithVerb);
}
