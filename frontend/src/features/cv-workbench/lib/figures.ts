/**
 * @file figures.ts
 * @description Whether a line of a CV states an amount, in six languages. What is certainly no
 * amount (dates, versions, names, phone numbers) is taken out; any digit left counts. In doubt it is a
 * figure: a weak line may pass, but a line with a number should not be told it has none.
 */

const words = (text: string) => text.trim().split(/\s+/).join('|');

const MONTH =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const YEAR = '(?:19[5-9]\\d|20[0-3]\\d)';

/** Products and standards whose number is part of the name. */
const NUMBERED = [
  'python|java|javascript|typescript|php|ruby|swift|kotlin|html|css|c\\+\\+|c#|\\.net(?: core| framework)?|es',
  'node(?:\\.?js)?|react(?:\\.?js)?|angular(?:\\.?js)?|vue(?:\\.?js)?|next(?:\\.?js)?|laravel|django|rails|spring(?: boot)?|bootstrap',
  'web|industry|công nghiệp|cách mạng công nghiệp|oauth|http|bluetooth|usb|wi-?fi',
  'windows(?: server)?|macos|ios|android|ubuntu|microsoft|office|dynamics|sql server|mysql|postgresql|autocad|unity|unreal engine',
  'iso(?:/iec)?|iec|ieee|ifrs|ias|vas|tcvn|rfc|pci dss|covid|quận|district|formula',
].join('|');

/** No amounts, whatever is around them. Longer forms come before the ones they contain. */
const NOT_AMOUNTS = [
  // Phone numbers: +84 909 123 456, 0909 123 456, (555) 019-2834
  /\+\d(?:[\s().-]*\d){8,}|(?<![\d.,])0\d(?:[\s.-]?\d){7,9}(?!\d)|\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g,
  /(?<!\d)(?:24\s?[/x]\s?7|24\s?\/\s?24|365\s?\/\s?365)(?!\d)/gi,
  // Dates
  new RegExp(`(?<!\\d)\\d{1,2}[/.-]\\d{1,2}[/.-]${YEAR}(?!\\d)|(?<!\\d)${YEAR}[/.-]\\d{1,2}(?:[/.-]\\d{1,2})?(?!\\d)`, 'g'),
  new RegExp(`(?<!\\d)(?:0?[1-9]|1[0-2])[/.-]${YEAR}(?!\\d)`, 'g'),
  new RegExp(`\\b(?:\\d{1,2}(?:st|nd|rd|th)?\\s+)?${MONTH}\\.?(?:\\s+\\d{1,2}(?:st|nd|rd|th)?(?!\\d),?)?(?:\\s+${YEAR})?\\b`, 'g'),
  /(?<!(?:mỗi|hàng|một|\d)\s*)tháng\s+(?:1[0-2]|0?[1-9])(?!\d)/giu,
  /ngày\s+\d{1,2}(?=\s*(?:\/|tháng))(?:\/\d{1,2})?/giu,
  /quý\s+[1-4](?!\d)/giu,
  /(?:19|20)\d{2}\s?(?:年度?|년도?|학년도)|(?:令和|平成|昭和|民國|民国)\s?\d{1,3}\s?年度?/g,
  // 3月 is March, 3ヶ月 and 3个月 are not
  /(?<!\d)(?:1[0-2]|0?[1-9])\s?[月월](?:\s?\d{1,2}\s?[日号號일])?/g,
  /第\s?[1-4]\s?(?:四半期|季度)|(?<!\d)[1-4]\s?분기/g,
  /['’]\d{2}(?!\d)/g,
  // Versions and names
  new RegExp(`(?<![\\p{Script=Latin}\\p{N}])(?:${NUMBERED})[\\s-]v?\\d+(?:[.:]\\d+)*(?![\\d%])`, 'giu'),
  /(?<![\p{L}\p{N}])(?:[23]D|[3-6]G)(?![\p{L}\p{N}])/gu,
];
/** HTML5, S3, C++20. Not x3, top-10 or USD500. */
const NAME_WITH_DIGIT = /(?<![\p{Script=Latin}\p{M}\p{N}])(?!(?:x|usd|vnd|vnđ|eur|gbp|jpy|krw|sgd|rm|rs)\d)\p{Script=Latin}[\p{Script=Latin}\p{M}]*[+#]*\d[\p{Script=Latin}\d]*(?:\.\d+)*/giu;

/** What a year-like number in front makes an amount: "2019 orders". */
const COUNTED = words(`orders customers users clients people guests students units items products calls tickets members
  đơn khách người sản phẩm lượt cuộc học sinh sinh viên nhân viên`);
const YEAR_ALONE = new RegExp(`(?<![\\d.,])${YEAR}(?!\\d|%|[.,]\\d)`, 'g');

function withoutYears(line: string): string {
  return line.replace(YEAR_ALONE, (year, at: number) => {
    const next = line.slice(at + year.length);
    // "2000 sản phẩm" is more likely an amount than a year.
    const isRound = year.endsWith('00') && /^\s*\+?\s*\p{L}/u.test(next);
    return isRound || new RegExp(`^\\s*(?:${COUNTED})(?!\\p{L})`, 'iu').test(next) ? year : ' ';
  });
}

/* Numbers written as words ---------------------------------------------------------------------- */

const LETTER = '[\\p{L}\\p{M}]';
const VI_COUNTED =
  'chi nhánh|cửa hàng|người|nhân viên|nhân sự|nhóm|đội|dự án|khách|lớp|tháng|năm|tuần|ngày|giờ|lần|sản phẩm|đơn|hợp đồng|công ty|' +
  'tỉnh|thành phố|quốc gia|nước|phòng|bộ phận|đối tác|giải|bài|trường|học sinh|sinh viên|kỹ sư|thành viên|hệ thống|ứng dụng|kênh|' +
  'chiến dịch|quý|kho|nhà máy|cơ sở|khu|triệu|nghìn|ngàn|trăm|tỷ|mươi';
const CJK_DIGIT = '[二三四五六七八九十百千万萬亿億两兩]';
const JA_ZH_COUNTED =
  '店舗|名|人|件|社|年|[ヶヵケかカ]月|週|日間|天|時間|小时|小時|回|倍|割|成|つ|個|个|台|校|拠点|部署|チーム|[かカヶ]国|国|國|円|元|本|冊|枚|種|种|部門|部门|' +
  '家|位|次|项|項|所|支|款|场|場|份|套|条|條|门|門|间|間|省|市|组|組|周';

const NUMBER_WORDS = [
  // Vietnamese; `năm` is also "year" and `ba` in names, so those need something counted.
  new RegExp(`(?<!${LETTER}|thứ |cả |tháng |quý )(?:hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)(?:\\s+${LETTER}+)?\\s+(?:${VI_COUNTED})(?!${LETTER})`, 'iu'),
  new RegExp(`(?<!${LETTER})(?:(?:chục|trăm|nghìn|ngàn|triệu)|(?:tỷ|tỉ)(?!\\s+(?:lệ|giá|trọng|số|suất|mỉ)))(?!${LETTER})`, 'iu'),
  // English; `one` and `both` say no amount.
  new RegExp(
    `(?<!${LETTER}|-)(?:${words(`two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen
      seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundreds? thousands? millions? billions?
      dozens? doubled doubling tripled tripling quadrupled halved halving`)})(?!${LETTER})(?!\\s+sigma|-factor|-way)`,
    'iu',
  ),
  // Japanese and Chinese; a lone 一 is mostly "a", and 第三 "the third".
  new RegExp(`(?<!第)(?:${CJK_DIGIT}|一(?=[年億亿万萬千百割倍ヶか]))${CJK_DIGIT}*\\s?(?:多|余|餘|数|數)?(?:${JA_ZH_COUNTED})`, 'u'),
  /[数數上近超逾][十百千万萬亿億]|倍増|倍增|半減|半减|減半|减半|翻倍|翻番/u,
  // Korean
  /(?<![가-힣])(?:(?:두|세|네|열|다섯|여섯|일곱|여덟|아홉|스무)\s(?!번째)[가-힣]|(?:두|세|네)(?:개|명|곳|달|배)(?![가-힣]{2})|수?[십백천만억]\s?(?:여\s?)?(?:명|건|원|개|대|배|곳)|절반)/u,
];

const VI_NUMBER = 'một|hai|ba|bốn|tư|năm|sáu|bảy|tám|chín|mười';
/** Multiples and fractions: "gấp đôi", "by a third", "三分之一", "倍に", "절반". */
const PROPORTIONS = [
  new RegExp(
    `(?<!${LETTER})(?:gấp\\s+(?:đôi|rưỡi|bội|${VI_NUMBER})|nhân\\s+(?:đôi|ba)|rưỡi|(?:${VI_NUMBER})\\s+phần\\s+(?:${VI_NUMBER}|trăm)|` +
      `nửa(?!\\s+(?:đầu|cuối|sau|trước|đêm|vời|chừng)))(?!${LETTER})`,
    'iu',
  ),
  new RegExp(
    `(?<!${LETTER})(?:(?:by|in|to|than|over|about|almost|nearly|one)\\s+(?:a\\s+)?half|(?<!(?:first|second|other)\\s)half\\s+(?:of|the|a)|` +
      `(?:(?:by|to|than|over|about|almost|nearly)\\s+an?|one)[\\s-](?:third|quarter|fifth|sixth|eighth|tenth)|an?\\s+(?:third|quarter|fifth|tenth)\\s+of|` +
      `(?:${words('two three four five six seven eight nine ten twenty hundred thousand multi several')})-?fold|twice|thrice|` +
      `(?:double|triple|quadruple|halve)s?\\s+(?:the|our|its|their|my|sales|revenue|output|profits?|traffic))(?!${LETTER}|\\s+part|-part)`,
    'iu',
  ),
  /[一二三四五六七八九十百两兩]\s?分(?:之|の)\s?[一二三四五六七八九十百]+|(?:一|[数數几幾])倍|倍(?:に|の|以上)|翻[一二三两兩]番|一半|半[数數分]|(?<![上下前后後])半(?:年|个月|個月|月|天|日|小时|小時)/u,
  /[이삼사오육칠팔구십]\s?분의\s?[일이삼사오육칠팔구]|(?<![가-힣])(?:(?:두|세|네|다섯|열|몇)\s?배|배로\s?(?:늘|증가|성장|향상|확대|키|뛰)|반(?:으로|\s?이상)|반년|과반)|[갑곱]절/u,
];

const URL = /\S*(?:\/\/|www\.|@)\S*/gi;
/** Neither a unit nor a name can be around these. */
const CERTAIN = /[$€£¥₩₫]\s?\d[\d.,]*(?:\s?[a-z]{1,2}\b)?|\d[\d.,]*\s?%/iu;
const ANY_DIGIT = /\d+(?:[.,]\d+)*\+?(?:\p{Script=Latin}{1,4}(?!\p{L})|[\u3040-\u9FFF\uAC00-\uD7AF])?/u;

/** The amount the line states, or `undefined`. */
export function findFigure(text: string): string | undefined {
  // A list number is not part of the line; full-width digits are digits.
  const line = text
    .replace(/^\s*[①-⑳]/u, '')
    .normalize('NFKC')
    .replace(/^\s*\(?\d{1,2}[.)、:]\s*(?!\d)/, '')
    .replace(URL, ' ');
  const certain = CERTAIN.exec(line);
  if (certain) return certain[0];

  const amounts = NOT_AMOUNTS.reduce((rest, pattern) => rest.replace(pattern, ' '), line).replace(NAME_WITH_DIGIT, ' ');
  const found = ANY_DIGIT.exec(withoutYears(amounts)) ?? [...NUMBER_WORDS, ...PROPORTIONS].map((pattern) => pattern.exec(line)).find(Boolean);
  return found?.[0].trim();
}
