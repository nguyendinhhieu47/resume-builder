/**
 * @file section-aliases.ts
 * @description The headings that other tools and people write, by section, in lower case and with "&"
 * for "and". Those of EzCV itself come from `cvPdfLabels`.
 */

export type SectionKind =
  | 'contact'
  | 'summary'
  | 'objective'
  | 'experience'
  | 'education'
  | 'skills'
  | 'projects'
  | 'languages'
  | 'certifications'
  | 'awards'
  | 'volunteer'
  | 'interests'
  | 'references';

/** One line per language: English, Vietnamese, Chinese and Japanese words in Han characters, Japanese, Korean. */
const ALIASES: Record<SectionKind, readonly string[]> = {
  contact: [
    'contact|contacts|contact me|contact information|contact info|contact details|get in touch|personal information|personal info|personal details|personal data',
    'thông tin cá nhân|thông tin liên hệ|thông tin liên lạc|thông tin chung|thông tin ứng viên|liên hệ|liên lạc',
    '联系方式|联系信息|个人信息|基本信息|聯絡方式|聯絡資訊|聯絡資料|個人資料|個人資訊|基本資料|連絡先|基本情報|個人情報',
    '연락처|인적사항|개인정보|기본정보',
  ],
  summary: [
    'summary|professional summary|executive summary|profile|about|about me|personal profile|personal details & summary|career summary|summary of qualifications|personal statement|personal summary|who i am|professional profile|career profile|profile summary|career overview|professional overview|about myself',
    'tóm tắt|tóm tắt bản thân|giới thiệu|giới thiệu bản thân|tóm tắt nghề nghiệp|tổng quan|giới thiệu về bản thân|giới thiệu chung|sơ lược bản thân|sơ lược|đôi nét về bản thân|đôi nét về tôi|về tôi|về bản thân|tóm lược|tóm tắt chuyên môn|tóm tắt hồ sơ',
    '个人简介|个人总结|自我评价|簡介|個人簡介|自我介紹|自己pr|職務要約|自我介绍|个人概述|个人优势|關於我|個人優勢|自傳|自己紹介|職務概要',
    'プロフィール',
    '자기소개|요약|프로필|경력요약',
  ],
  objective: [
    'objective|career objective|objectives|career goal|career goals|career aspirations',
    'mục tiêu nghề nghiệp|mục tiêu|định hướng nghề nghiệp|mục tiêu công việc|mục tiêu bản thân',
    '求职意向|职业目标|職涯目標|志望動機|职业规划|求職意向|應徵動機|志望理由',
    'キャリア目標',
    '지원동기|경력목표|지원동기및포부|입사후포부',
  ],
  experience: [
    'experience|work experience|professional experience|employment history|career history|work history|appointments & professional practice|employment|professional background|relevant experience|relevant work experience|related experience|professional history|work & experience|positions held|internships|internship experience',
    'kinh nghiệm|kinh nghiệm làm việc|kinh nghiệm chuyên môn|quá trình công tác|lịch sử làm việc|quá trình làm việc|quá trình làm việc & kinh nghiệm|kinh nghiệm công việc|kinh nghiệm nghề nghiệp|kinh nghiệm công tác|kinh nghiệm thực tế|kinh nghiệm thực tập|kinh nghiệm & quá trình công tác',
    '工作经历|工作经验|工作經歷|工作經驗|職歴|職務経歴|工作履历|实习经历|实习经验|工作背景|實習經歷|實習經驗|職務經歷|職務経歴詳細|職務経歴書詳細|業務経験|実務経験',
    '경력|경력사항|직무경력|경력상세|업무경험|근무경력|인턴경험',
  ],
  education: [
    'education|academic background|education & academic credentials|qualifications|educational background|education & training|education & qualifications|academic history|academic qualifications|academics|studies',
    'học vấn|trình độ học vấn|đào tạo|học vấn & đào tạo|quá trình học tập|quá trình đào tạo|quá trình học vấn|bằng cấp|trình độ chuyên môn|học vấn & bằng cấp|học vấn & chứng chỉ|trình độ học vấn & chuyên môn|học tập',
    '教育背景|教育经历|教育經歷|學歷|学歴|学历|学习经历|學習經歷|教育程度|教育|学歴詳細',
    '학력|학력사항|교육|학력및교육|교육사항',
  ],
  skills: [
    'skills|technical skills|core competencies|skills & competencies|core competencies & skills|technologies|tech stack|key skills|core skills|professional skills|skill set|skillset|skills & tools|skills & technologies|skills & expertise|technical skills & tools|technical expertise|hard skills|soft skills|other skills|areas of expertise|expertise|competencies|tools & technologies',
    'kỹ năng|kỹ năng chuyên môn|kỹ năng công nghệ|năng lực cốt lõi|năng lực chuyên môn|kĩ năng|kỹ năng mềm|kỹ năng cứng|kỹ năng & công cụ|kỹ năng cá nhân|kỹ năng làm việc|kỹ năng nghề nghiệp|kỹ năng nổi bật|các kỹ năng|kỹ năng khác|kỹ năng tin học|trình độ tin học|công nghệ sử dụng',
    '专业技能|技能|技術技能|專長與技能|技能特长|个人技能|职业技能|技术栈|个人能力|專長|技能專長|個人技能|工作技能|得意分野',
    'スキル|技術スキル|活かせる経験・知識・技術|活かせる経験・知識・スキル|スキル・知識|保有スキル|テクニカルスキル|pcスキル',
    '보유기술|기술스택|직무역량|스킬|보유스킬|핵심역량|역량',
  ],
  projects: [
    'projects|key projects|technical projects|personal projects|key projects & initiatives|selected case studies|publications & research projects|project experience|selected projects|personal & side projects|side projects|portfolio|publications|research|research experience',
    'dự án|dự án tiêu biểu|dự án cá nhân|dự án kỹ thuật|dự án & sáng kiến|dự án đã tham gia|dự án đã thực hiện|các dự án|các dự án đã tham gia|dự án nổi bật|dự án tham gia|kinh nghiệm dự án|đồ án|sản phẩm tiêu biểu|công trình nghiên cứu|nghiên cứu khoa học',
    '项目经历|项目经验|專案經歷|作品集|開発実績|项目|科研经历|作品|專案|專案經驗|專案作品|制作実績|研究実績',
    'プロジェクト|プロジェクト経験|プロジェクト実績|ポートフォリオ',
    '프로젝트|프로젝트경험|프로젝트경력|포트폴리오',
  ],
  languages: [
    'languages|language skills|language proficiency|foreign languages',
    'ngoại ngữ|ngôn ngữ|trình độ ngoại ngữ|trình độ ngôn ngữ|kỹ năng ngoại ngữ|kỹ năng ngôn ngữ|khả năng ngoại ngữ',
    '语言能力|語言能力|語学|語学力|外语能力|语言|外语水平|外語能力|語言|言語|語学能力',
    '語学スキル',
    '어학|어학능력|외국어|외국어능력|언어|언어능력',
  ],
  certifications: [
    'certifications|certificates|licenses|certifications & licenses|board licenses & certifications|certificate|certification|licenses & certifications|licences & certifications|certificates & licenses|certifications & training|certificates & courses|courses|courses & certifications|training|training & certifications|professional development',
    'chứng chỉ|chứng chỉ & bằng cấp|giấy phép|chứng chỉ hành nghề|chứng nhận|chứng chỉ & khóa học|các chứng chỉ|bằng cấp & chứng chỉ|khóa học|các khóa học|khóa đào tạo|khóa học & chứng chỉ',
    '证书|资格证书|證照|專業證照|資格|资质证书|技能证书|证书资质|培训经历|證書|專業證書|證照資格|語言證照|培訓經歷|保有資格|取得資格',
    '免許・資格|資格・スキル',
    '자격증|자격및면허|자격증및어학|자격사항|자격증/면허|교육이수',
  ],
  awards: [
    'awards|honors|awards & honors|honors & awards|achievements|award|honours|honours & awards|awards & honours|awards & achievements|achievements & awards|key achievements|accomplishments|scholarships|scholarships & awards',
    'giải thưởng|thành tích|danh hiệu|học bổng|khen thưởng|giải thưởng & thành tích|thành tích & giải thưởng|thành tích nổi bật|thành tích đạt được|danh hiệu & giải thưởng|học bổng & giải thưởng',
    '荣誉奖项|获奖经历|榮譽獎項|獲獎紀錄|受賞歴|所获奖项|获奖情况|荣誉|荣誉证书|奖项|獎項|得獎紀錄|榮譽|受賞|表彰|表彰歴',
    '受賞・表彰',
    '수상|수상내역|수상경력|수상이력',
  ],
  volunteer: [
    'volunteer|volunteering|volunteer experience|community service|extracurricular activities|volunteer work|volunteering experience|volunteer activities|activities|extracurricular|extra-curricular activities|leadership & activities|community involvement',
    'hoạt động tình nguyện|hoạt động xã hội|tình nguyện|hoạt động ngoại khóa|hoạt động|các hoạt động|hoạt động khác|hoạt động đoàn hội|hoạt động cộng đồng|hoạt động ngoại khoá|hoạt động xã hội & tình nguyện|công tác xã hội',
    '志愿经历|志願服務|志愿者经历|志愿服务|社团活动|校园经历|社会实践|社團經驗|社團活動|課外活動|志工服務',
    'ボランティア|ボランティア経験|ボランティア活動|サークル活動',
    '봉사활동|대외활동|봉사|교내활동',
  ],
  interests: [
    'interests|hobbies|interests & hobbies|interests & passions|interest|hobby|hobbies & interests|personal interests',
    'sở thích|sở thích cá nhân|sở thích & hoạt động',
    '兴趣爱好|興趣愛好|趣味|兴趣|爱好|兴趣与爱好|興趣|嗜好|興趣與嗜好',
    '趣味・特技|特技・趣味|趣味・興味',
    '취미|관심사|취미/특기|취미및특기|특기',
  ],
  references: [
    'references|professional references|referees',
    'người tham chiếu|người giới thiệu|người tham khảo|người liên hệ tham khảo|thông tin tham chiếu|thông tin tham khảo|người xác nhận|tham chiếu',
    '推荐人|推薦人|证明人|證明人|推薦者|推荐信|推薦状',
    'リファレンス',
    '추천인|추천서',
  ],
};

export const SECTION_ALIASES = Object.fromEntries(
  Object.entries(ALIASES).map(([kind, rows]) => [kind, rows.flatMap((row) => row.split('|'))])
) as Record<SectionKind, string[]>;

/** What stands over the whole page, and starts no section. */
export const DOCUMENT_TITLES: ReadonlySet<string> = new Set(
  [
    'curriculum vitae|cv|resume|résumé|my resume',
    'sơ yếu lý lịch|sơ yếu lí lịch|hồ sơ xin việc|hồ sơ ứng viên|lý lịch cá nhân',
    '个人简历|简历|簡歷|履歷|履歷表|個人履歷|履歴書|職務経歴書',
    '이력서|경력기술서|자기소개서',
  ].flatMap((row) => row.split('|'))
);
