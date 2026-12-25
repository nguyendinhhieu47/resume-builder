/**
 * @file line-kind.ts
 * @description What a line of an entry looks like: a company or a position, a school or a degree, a
 * place, or a sentence about what was done. `null` when the words do not tell.
 */

const word = (list: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${list})(?![\\p{L}\\p{N}])`, 'iu');
const first = (list: string) => new RegExp(`^(?:${list})(?![\\p{L}\\p{N}])`, 'iu');

const LEGAL_FORM = word(
  'inc|llc|ltd|co\\.,?\\s?ltd|corp|corporation|gmbh|plc|jsc|pte|công ty|cty|ctcp|tnhh|tập đoàn|tổng công ty'
);
const CJK_COMPANY = /株式会社|有限会社|合同会社|㈱|株式會社|公司|集团|集團|주식회사|유한회사|\(주\)|㈜|事務所|银行|銀行|은행|병원|病院|医院|醫院|法人|協会|학교|学校|學校/u;
const VI_ORGANIZATION = first(
  'ngân hàng|trường|bệnh viện|đại học|học viện|trung tâm|viện|cửa hàng|nhà hàng|khách sạn|chi nhánh|clb|câu lạc bộ|sở|ubnd|ủy ban|nhà máy|xí nghiệp|hợp tác xã|văn phòng|quỹ|hội|siêu thị|báo|đài|tổ chức|nhóm thiện nguyện'
);
const COMPANY = word(
  'company|group|bank|university|college|school|hospital|institute|agency|studios?|labs?|laborator(?:y|ies)|solutions|technologies|holdings?|software|foundation|association|club|cent(?:er|re)|hotel|restaurant|factory|ministry|partners|systems|services|consulting|ventures|enterprises?|industries|logistics|media|airlines|academy|charity|bệnh viện|ngân hàng'
);
const POSITION = word(
  'engineer|developer|manager|director|analyst|designer|consultant|specialist|coordinator|assistant|intern(?:ship)?|officer|lead(?:er)?|head|architect|administrator|accountant|teacher|lecturer|professor|nurse|pharmacist|technician|supervisor|executive|representative|associate|trainee|apprentice|secretary|receptionist|clerk|cashier|chef|cook|driver|editor|writer|copywriter|journalist|researcher|scientist|fellow|recruiter|tutor|(?:co-?)?founder|owner|ceo|cto|cfo|coo|president|freelancer?|programmer|tester|auditor|translator|interpreter|salesperson|salesman|barista|waiter|waitress|operator|worker|volunteer|mentor|photographer|planner|strategist|buyer|controller|bookkeeper|counsel|lawyer|paralegal|therapist|instructor|trainer|electrician|mechanic|marketer|product owner|scrum master'
);
const VI_POSITION = first(
  'nhân viên|trưởng|phó|tổ trưởng|nhóm trưởng|giám đốc|tổng giám đốc|chuyên viên|chuyên gia|kỹ sư|kĩ sư|lập trình viên|thực tập|kế toán|trợ lý|thư ký|giáo viên|giảng viên|trợ giảng|gia sư|cộng tác viên|điều phối|giám sát|công nhân|kỹ thuật viên|y tá|điều dưỡng|bác sĩ|dược sĩ|luật sư|tư vấn viên|biên tập viên|biên dịch|phiên dịch|tình nguyện viên|lễ tân|tài xế|lái xe|thủ quỹ|thủ kho|thu ngân|kiểm toán|kiến trúc sư|phục vụ|đầu bếp|bếp trưởng|chủ nhiệm|chủ tịch|quản đốc|nhà thiết kế|phóng viên|bán hàng|thành viên|quản lý (?:dự án|cửa hàng|nhân sự|kho|chất lượng|sản xuất|vận hành|bán hàng|kinh doanh)$'
);
const CJK_POSITION = /工程师|工程師|经理|經理|主管|总监|總監|专员|專員|助理|实习生|實習生|会计$|會計$|教师|教師|老师|设计师|設計師|顾问|顧問|店员|店員|エンジニア|担当$|課長|部長|主任|係長|マネージャー|リーダー|デザイナー|営業$|営業職|事務職|一般事務|店長|インターン|アルバイト|講師|正社員|スタッフ|プログラマー|コンサルタント|엔지니어|개발자|매니저|팀장|과장|부장|대리$|사원$|주임|인턴|디자이너|담당$|컨설턴트|강사|팀원|보조$/u;

export type JobKind = 'company' | 'position';

export function jobKind(text: string): JobKind | null {
  // "Kế toán trưởng" is a position, "Công ty Kế toán Sao Mai" a company, "Recruiter, Acme Ltd" both.
  if (VI_POSITION.test(text)) return 'position';
  if (LEGAL_FORM.test(text) || VI_ORGANIZATION.test(text) || CJK_COMPANY.test(text)) return 'company';
  if (POSITION.test(text) || CJK_POSITION.test(text)) return 'position';
  return COMPANY.test(text) ? 'company' : null;
}

const SCHOOL = word(
  'university|college|institute|academy|school|polytechnic|đại học|học viện|trường|thpt|thcs|trung học|trung tâm|cao đẳng nghề'
);
const CJK_SCHOOL = /大学(?!院?卒)|大學|学院|學院|高校|高等学校|高中|中学|中學|専門学校|대학|고등학교|학원/u;
const DEGREE = word(
  "bachelor(?:'?s)?|masters?|master's|doctor(?:ate)?|ph\\.?d\\.?|b\\.?sc?\\.?|b\\.?a\\.?|m\\.?sc?\\.?|m\\.?a\\.?|m\\.?b\\.?a\\.?|b\\.?eng|m\\.?eng|associate|diploma|degree|engineer|cử nhân|kỹ sư|kĩ sư|thạc sĩ|thạc sỹ|tiến sĩ|tiến sỹ|cao đẳng|trung cấp|bằng|chuyên ngành|ngành"
);
const CJK_DEGREE = /学士|學士|硕士|碩士|修士|博士|本科|大专|专业|專業|学部|学科|専攻|卒業|卒$|학사|석사|박사|학과|전공/u;

export type SchoolKind = 'school' | 'degree';

export function schoolKind(text: string): SchoolKind | null {
  // "Cao đẳng Kế toán" may be either: the start of the line decides, then the school.
  if (/^(?:cử nhân|kỹ sư|kĩ sư|thạc s[ĩỹ]|tiến s[ĩỹ]|bachelor|master|ph\.?d)/iu.test(text)) return 'degree';
  if (SCHOOL.test(text) || CJK_SCHOOL.test(text)) return 'school';
  return DEGREE.test(text) || CJK_DEGREE.test(text) ? 'degree' : null;
}

/** Vietnamese without its marks, as `withoutMarks` leaves it. */
const REMARK = first(
  "(?:xep )?loai|(?:dat |nhan |gianh )?hoc bong|thu khoa|a khoa|c?gpa|diem|do an|de tai|luan van|khoa luan|sinh vien (?:gioi|xuat sac|tieu bieu|5 tot)|" +
    "graduated with|(?:first|second|upper second|lower second)[- ]class|(?:with )?(?:high )?distinction|(?:relevant |key |selected )?(?:coursework|courses|modules)|dean['’]?s list|(?:\\p{L}+ )?scholarship|(?:summa |magna )?cum laude|thesis|dissertation|valedictorian|top \\d"
);
const CJK_REMARK = /^(?:首席|卒業論文|卒論|卒業研究|成績|特待生|[一二三]等|国家|國家|优秀|優秀|主修课程|主要课程|毕业论文|畢業論文|绩点|수석|차석|우등|졸업\s?논문|학점|평점|성적|이수)|奨学金|奖学金|獎學金|장학/u;
/** "Tốt nghiệp loại Khá" is a remark, "Tốt nghiệp Đại học Kinh tế" may name the school. */
const FINISHED = /^(?:tot nghiep|graduated(?: from)?|honou?rs)(?![\p{L}\p{N}])\s*/iu;
const GRADE = /[\s,(-]*(?:(?:xep )?loai|hang) .*$/iu;
const PLAIN_SCHOOL = word('dai hoc|cao dang|hoc vien|truong|thpt|thcs|trung hoc|trung cap');

const withoutMarks = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC');

/** Whether the line tells how somebody studied: a grade, an honour, a grant. It never names a school. */
export function isSchoolRemark(text: string): boolean {
  const plain = withoutMarks(text.trim());
  if (REMARK.test(plain) || CJK_REMARK.test(text)) return true;
  if (!FINISHED.test(plain)) return false;
  const rest = plain.replace(FINISHED, '');
  const name = rest.replace(GRADE, '');
  if (!PLAIN_SCHOOL.test(name) && schoolKind(name) === null) return true;
  // "Tốt nghiệp Đại học loại Giỏi" has no name in it.
  return name !== rest && name.split(/\s+/).length <= 2;
}

const PLACE = new RegExp(
  `^(?:(?:tp\\.?|thành phố|tỉnh|quận|huyện)\\s*)?(?:${[
    'hà nội|hồ chí minh|hcm|hcmc|tphcm|sài gòn|đà nẵng|hải phòng|cần thơ|huế|nha trang|đà lạt|vũng tàu|bình dương|đồng nai|biên hòa|bắc ninh|bắc giang|hải dương|hưng yên|quảng ninh|hạ long|nghệ an|vinh|thanh hóa|quảng nam|hội an|quảng ngãi|bình định|quy nhơn|khánh hòa|lâm đồng|đắk lắk|long an|tiền giang|an giang|kiên giang|thái nguyên|nam định|thái bình|ninh bình|việt nam|toàn quốc|từ xa',
    'ha ?noi|ho chi minh(?: city)?|saigon|da ?nang|hai ?phong|can tho|hue|da lat|vung tau|binh duong|dong nai|bien hoa|bac ninh|bac giang|hai duong|hung yen|quang ninh|ha long|nghe an|thanh hoa|quang nam|hoi an|quang ngai|binh dinh|quy nhon|khanh hoa|lam dong|thai nguyen|nam dinh|thai binh|ninh binh|vietnam|viet nam|singapore|bangkok|thailand|kuala lumpur|malaysia|jakarta|indonesia|manila|philippines|tokyo|osaka|kyoto|nagoya|japan|seoul|busan|korea|south korea|beijing|shanghai|shenzhen|guangzhou|hong kong|china|taipei|taiwan|india|bangalore|mumbai|new delhi|sydney|melbourne|australia|london|manchester|uk|united kingdom|england|paris|france|berlin|munich|germany|amsterdam|netherlands|dublin|ireland|toronto|vancouver|canada|new york|san francisco|los angeles|seattle|chicago|boston|austin|usa?|united states|remote|hybrid|on-?site',
    '東京都?|大阪[府市]?|京都[府市]?|名古屋市?|横浜市?|福岡[県市]?|札幌市?|神戸市?|日本|在宅|リモート|北京市?|上海市?|深圳市?|广州市?|杭州市?|成都市?|中国|臺北市?|台北市?|新北市?|台中市?|高雄市?|香港|远程|遠端',
    '서울(?:특별시|시)?|부산(?:광역시|시)?|인천(?:광역시|시)?|대구(?:광역시|시)?|대전(?:광역시|시)?|광주(?:광역시|시)?|수원시?|성남시?|판교|대한민국|재택',
  ].join('|')})(?:\\s+(?:city|province|\\S{1,4}[구区區]))?$`,
  'iu'
);

const ADDRESS_PART = /^(?:(?:số|quận|huyện|phường|xã|đường|p\.|q\.|district|ward)\s?[\p{L}\p{N}]|\d+[\p{L}/]*\s)/iu;
const NAME_PART = /^(?:\p{Lu}|\p{Lo})[\p{L}\p{N} .'-]{1,24}$/u;

/**
 * "Đà Nẵng", "Nha Trang, Việt Nam", "Austin, TX", "Remote".
 * `hasNames`: the entry has all its names, so "Cầu Giấy, Hà Nội" is no company in Hanoi.
 */
export function isPlace(text: string, hasNames = false): boolean {
  const parts = text.replace(/^[(（]|[)）]$/g, '').split(/\s*[,，、/]\s*/).filter(Boolean);
  if (parts.length === 0 || parts.length > 4 || text.length > 60 || /\s{2,}|\t/.test(text)) return false;
  if (parts.every((part) => PLACE.test(part))) return true;
  if (parts.length === 1 || jobKind(text) !== null) return false;
  if (parts.length === 2 && /^[A-Z]{2}$/.test(parts[1]) && /^\p{Lu}[\p{L} .'-]+$/u.test(parts[0])) return true;
  const isKnown = (part: string) => PLACE.test(part) || ADDRESS_PART.test(part) || (hasNames && NAME_PART.test(part));
  return PLACE.test(parts[parts.length - 1]) && parts.every(isKnown);
}

const isCapital = (part: string) => /^[\p{Lu}\p{N}]/u.test(part);

/**
 * Whether the line tells what was done, or is the rest of a sentence, and so names nothing.
 * `kind`: what the words say it is, which weighs more than its length.
 */
export function isSentence(text: string, kind: string | null): boolean {
  if (/[.。;；!?！？,，、:：]$/u.test(text) && !/(?<![\p{L}])(?:inc|ltd|co|corp|jr|sr|st|univ|dept|b\.?s|b\.?a|m\.?s|m\.?a|ph\.?d)\.$/iu.test(text)) return true;
  // "iOS Developer" is not the rest of a sentence.
  if (/^\p{Ll}(?!\p{Lu})/u.test(text)) return true;
  if (/を|(?:した|する|ました|しました|함|했음|습니다)$|(?:을|를)\s|^(?:负责|負責|参与|參與|完成)/u.test(text)) return true;
  const parts = text.split(/\s+/);
  if (text.length > 110 || parts.length > 14) return true;
  if (/^\p{Lu}\p{Ll}+ed\s/u.test(text) && parts.slice(1).filter(isCapital).length * 2 < parts.length - 1) return true;
  if (kind !== null) return false;
  // "Xếp loại: Giỏi" is a remark.
  if (/^[^:：]{2,30}[:：]\s*\S/u.test(text)) return true;
  return parts.length >= 5 && parts.filter(isCapital).length < parts.length * 0.34;
}
