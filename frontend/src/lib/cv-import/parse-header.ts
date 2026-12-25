/**
 * @file parse-header.ts
 * @description The top of a CV and its contact section: name, title, contact and profiles.
 */

import type { Gender, ProfileEntry } from '../../contracts/cv.contract.ts';
import { isPlace, jobKind } from './line-kind.ts';
import {
  enrichProfilesWithPdfLinks,
  extractHandle,
  inferSocialNetwork,
  isSocialUrl,
  KNOWN_SOCIAL_HOST_RE,
  matchLabeledProfileToken,
} from './profile-links.ts';
import { EMAIL_SEARCH_RE, plainText, URL_SEARCH_RE } from './text-lines.ts';

const PHONE_SEARCH_RE = /(?:\+?\d[\d\s().-]{7,18}\d)/;

type Field = 'fullName' | 'title' | 'location' | 'dateOfBirth' | 'gender';

const label = (words: string) => new RegExp(`^(?:${words})\\s*[:：]\\s*`, 'iu');
/** Fields that some write with their names: "Ngày sinh: 02/03/1995". */
const FIELD_LABELS: readonly (readonly [Field, RegExp])[] = [
  ['fullName', label('họ và tên|họ tên|họ & tên|tên|full name|name|氏名|名前|姓名|이름|성명')],
  ['title', label('vị trí ứng tuyển|vị trí|nghề nghiệp|chức danh|applied position|position|job title|应聘职位|應徵職位|希望職種|지원분야')],
  ['location', label('địa chỉ(?: hiện tại| liên hệ| thường trú)?|nơi ở(?: hiện tại)?|address|location|住所|現住所|地址|住址|所在地|주소')],
  ['dateOfBirth', label('ngày sinh|ngày tháng năm sinh|sinh ngày|date of birth|dob|birthday|生年月日|出生日期|出生年月|생년월일')],
  ['gender', label('giới tính|gender|sex|性別|性别|성별')],
];
/** The name of a field whose value was taken out already. */
const EMPTY_LABEL_RE =
  /^(?:e-?mail|thư điện tử|điện thoại(?: di động)?|số điện thoại|sđt|đt|di động|tel|telephone|phone(?: number)?|mobile|cell|website|web|portfolio|link|facebook|zalo|linkedin|github|電話(?:番号)?|携帯|メール(?:アドレス)?|电话|手机|邮箱|電郵|手機|信箱|전화(?:번호)?|연락처|휴대폰|이메일)?\s*[:：.,()\-–—/]*$/iu;

function readGender(value: string): Gender | null {
  if (/^(?:nam|male|m|男性?|남성?|남자)$/iu.test(value)) return 'male';
  if (/^(?:nữ|female|f|女性?|여성?|여자)$/iu.test(value)) return 'female';
  return null;
}

export interface CvHeader extends Record<Exclude<Field, 'gender'>, string> {
  email: string;
  phone: string;
  website: string;
  gender: Gender | null;
  profiles: ProfileEntry[];
  /** Sentences above the first heading. */
  narrative: string[];
  /** What no field took. */
  unplaced: string[];
}

class HeaderReader {
  private readonly header: CvHeader = {
    fullName: '', title: '', location: '', dateOfBirth: '', gender: null, email: '', phone: '', website: '',
    profiles: [], narrative: [], unplaced: [],
  };
  private readonly seenProfiles = new Set<string>();

  read(lines: readonly string[], contactLines: readonly string[]): CvHeader {
    const texts = lines.map(plainText).filter(Boolean).filter((line, index) => !this.readContact(line, index > 0));
    for (const line of texts) {
      const isNameLike = !/[.!?]$/.test(line);
      if (!this.header.fullName && isNameLike && line.length <= 65) this.header.fullName = line;
      else if (!this.header.location && isPlace(line)) this.header.location = line;
      else if (!this.header.title && isNameLike && line.length <= 100) this.header.title = line;
      else this.header.narrative.push(line);
    }
    for (const line of contactLines.map(plainText).filter(Boolean)) {
      if (this.readContact(line)) continue;
      if (!this.header.location && (isPlace(line, true) || /^\d+\S*\s\p{Lu}/u.test(line))) this.header.location = line;
      else this.header.unplaced.push(line);
    }
    return this.header;
  }

  /** Takes the contact out of a line, `false` when it has none. Below the name a title may stand beside it. */
  private readContact(line: string, mayHaveTitle = false): boolean {
    let rest = line;
    let hasContact = false;
    const take = (text: string) => {
      rest = rest.replace(text, '  ');
      hasContact = true;
    };

    const email = EMAIL_SEARCH_RE.exec(rest)?.[0];
    if (email && !this.header.email) {
      this.header.email = email;
      take(email);
    }
    for (const found of [...(rest.match(URL_SEARCH_RE) ?? []), ...(rest.match(KNOWN_SOCIAL_HOST_RE) ?? [])]) {
      if (this.addAddress(found.replace(/[.,;)]+$/, ''))) take(found);
    }
    const parts = rest.split(/\s{2,}|\t|[|·•]/).map((part) => part.trim()).filter(Boolean);
    const others = parts.filter((part) => !this.readField(part, parts.length > 1));
    hasContact ||= others.length < parts.length;

    const left = others.flatMap((part) => {
      const phone = PHONE_SEARCH_RE.exec(part)?.[0].trim();
      if (!phone || this.header.phone || phone.replace(/\D/g, '').length < 8) return [part];
      this.header.phone = phone;
      hasContact = true;
      return [part.replace(phone, '').trim()];
    });
    if (!hasContact) return false;

    for (const part of left.map((text) => text.replace(/^[,;–—-]+\s*|\s*[,;–—-]+$/g, '')).filter((text) => !EMPTY_LABEL_RE.test(text))) {
      if (mayHaveTitle && !this.header.title && jobKind(part) === 'position') this.header.title = part;
      else if (!this.header.location && part.length <= 45 && !/\d{4}/.test(part)) this.header.location = part;
      else this.header.unplaced.push(part);
    }
    return true;
  }

  private addAddress(address: string): boolean {
    const url = address.startsWith('http') ? address : `https://${address}`;
    if (isSocialUrl(url)) {
      this.addProfile({ id: crypto.randomUUID(), network: inferSocialNetwork(url), username: extractHandle(url), url, hidden: false });
      return true;
    }
    if (this.header.website) return false;
    this.header.website = url;
    return true;
  }

  private addProfile(profile: ProfileEntry): void {
    const url = profile.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
    const user = `${profile.network.toLowerCase()}:${(profile.username || '').toLowerCase()}`;
    if ((url && this.seenProfiles.has(url)) || this.seenProfiles.has(user)) return;
    if (url) this.seenProfiles.add(url);
    this.seenProfiles.add(user);
    this.header.profiles.push(profile);
  }

  /** "GitHub: @khue", "Ngày sinh: 02/03/1995". */
  private readField(part: string, hasNeighbours: boolean): boolean {
    const profile = matchLabeledProfileToken(part);
    if (profile) {
      this.addProfile(profile);
      return true;
    }
    // EzCV prints these two without a name. A whole date among the contact is the day of birth.
    if (!this.header.dateOfBirth && /^\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)\d{2}$/.test(part)) {
      this.header.dateOfBirth = part;
      return true;
    }
    if (this.header.gender === null && hasNeighbours && !/^[a-z]$/i.test(part) && readGender(part)) {
      this.header.gender = readGender(part);
      return true;
    }
    const field = FIELD_LABELS.find(([, pattern]) => pattern.test(part));
    if (!field) return false;
    const [name, pattern] = field;
    const value = part.replace(pattern, '').trim();
    if (!value) return true;
    if (name === 'gender') {
      this.header.gender ??= readGender(value);
      return this.header.gender !== null;
    }
    if (this.header[name]) return false;
    this.header[name] = value;
    return true;
  }
}

/** `contactLines`: those under a heading such as "Liên hệ", wherever it stands. */
export function parseHeaderLines(lines: readonly string[], contactLines: readonly string[], links?: readonly string[]): CvHeader {
  const header = new HeaderReader().read(lines, contactLines);
  return { ...header, profiles: enrichProfilesWithPdfLinks(header.profiles, links) };
}
