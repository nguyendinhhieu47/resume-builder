/**
 * @file parse-text.ts
 * @description Geometry-aware multi-language CV parser for PDF, DOCX, Markdown, and plain text.
 * Supports EN, VI, ZH-CN, ZH-TW, JA, and KO section headings, column-separated (`  `)
 * header/entry lines, PDF annotation link enrichment, and leftover line review.
 */

import type {
  AwardEntry,
  CertificationEntry,
  EducationEntry,
  ExperienceEntry,
  InterestEntry,
  LanguageEntry,
  ProfileEntry,
  ProjectEntry,
  ReferenceEntry,
  Skill,
  VolunteerEntry,
} from '../../contracts/cv.contract.ts';
import {
  cleanText,
  CvImportError,
  detectCvLanguage,
  mapFluency,
  sanitizeImportedCvContent,
  type ImportedCvDraft,
} from './normalize-cv.ts';
import { allCvPdfLabels } from '../cv-pdf-labels.ts';
import { isPageChromeLine } from './pdf-layout.ts';
import { reviewImportedCv } from './review-import.ts';

type SectionKind =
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

/** What other tools and people write. The headings of EzCV itself come from `cvPdfLabels`. */
const SECTION_ALIASES: Record<SectionKind, readonly string[]> = {
  summary: [
    'summary',
    'professional summary',
    'executive summary',
    'profile',
    'about',
    'about me',
    'personal profile',
    'personal details',
    'personal details & summary',
    'tóm tắt',
    'tóm tắt bản thân',
    'giới thiệu',
    'giới thiệu bản thân',
    'tóm tắt nghề nghiệp',
    'tổng quan',
    '个人简介',
    '个人总结',
    '自我评价',
    '簡介',
    '個人簡介',
    '自我介紹',
    '自己pr',
    '職務要約',
    'プロフィール',
    '자기소개',
    '요약',
    '프로필',
  ],
  objective: [
    'objective',
    'career objective',
    'mục tiêu nghề nghiệp',
    'mục tiêu',
    '求职意向',
    '职业目标',
    '職涯目標',
    '志望動機',
    '지원동기',
    '경력목표',
  ],
  experience: [
    'experience',
    'work experience',
    'professional experience',
    'employment history',
    'career history',
    'work history',
    'appointments & professional practice',
    'kinh nghiệm',
    'kinh nghiệm làm việc',
    'kinh nghiệm chuyên môn',
    'quá trình công tác',
    'lịch sử làm việc',
    '工作经历',
    '工作经验',
    '工作經歷',
    '工作經驗',
    '職歴',
    '職務経歴',
    '경력',
    '경력사항',
    '직무경력',
  ],
  education: [
    'education',
    'academic background',
    'education & academic credentials',
    'qualifications',
    'học vấn',
    'trình độ học vấn',
    'đào tạo',
    'học vấn & đào tạo',
    '教育背景',
    '教育经历',
    '教育經歷',
    '學歷',
    '学歴',
    '학력',
    '학력사항',
  ],
  skills: [
    'skills',
    'technical skills',
    'core competencies',
    'skills & competencies',
    'core competencies & skills',
    'technologies',
    'tech stack',
    'kỹ năng',
    'kỹ năng chuyên môn',
    'kỹ năng công nghệ',
    'năng lực cốt lõi',
    'năng lực chuyên môn',
    '专业技能',
    '技能',
    '技術技能',
    '專長與技能',
    'スキル',
    '技術スキル',
    '보유기술',
    '기술스택',
    '직무역량',
  ],
  projects: [
    'projects',
    'key projects',
    'technical projects',
    'personal projects',
    'key projects & initiatives',
    'selected case studies',
    'publications & research projects',
    'dự án',
    'dự án tiêu biểu',
    'dự án cá nhân',
    'dự án kỹ thuật',
    'dự án & sáng kiến',
    '项目经历',
    '项目经验',
    '專案經歷',
    '作品集',
    'プロジェクト',
    '開発実績',
    '프로젝트',
  ],
  languages: [
    'languages',
    'language skills',
    'ngoại ngữ',
    'ngôn ngữ',
    'trình độ ngoại ngữ',
    '语言能力',
    '語言能力',
    '語学',
    '語学力',
    '어학',
    '어학능력',
    '외국어',
  ],
  certifications: [
    'certifications',
    'certificates',
    'licenses',
    'certifications & licenses',
    'board licenses & certifications',
    'chứng chỉ',
    'chứng chỉ & bằng cấp',
    'giấy phép',
    'chứng chỉ hành nghề',
    '证书',
    '资格证书',
    '證照',
    '專業證照',
    '資格',
    '免許・資格',
    '자격증',
  ],
  awards: [
    'awards',
    'honors',
    'awards & honors',
    'honors & awards',
    'achievements',
    'giải thưởng',
    'thành tích',
    'danh hiệu',
    'học bổng',
    '荣誉奖项',
    '获奖经历',
    '榮譽獎項',
    '獲獎紀錄',
    '受賞歴',
    '수상',
    '수상내역',
  ],
  volunteer: [
    'volunteer',
    'volunteering',
    'volunteer experience',
    'community service',
    'extracurricular activities',
    'hoạt động tình nguyện',
    'hoạt động xã hội',
    'tình nguyện',
    'hoạt động ngoại khóa',
    '志愿经历',
    '志願服務',
    'ボランティア',
    '봉사활동',
    '대외활동',
  ],
  interests: [
    'interests',
    'hobbies',
    'interests & hobbies',
    'interests & passions',
    'sở thích',
    '兴趣爱好',
    '興趣愛好',
    '趣味',
    '취미',
    '관심사',
  ],
  references: [
    'references',
    'professional references',
    'người tham chiếu',
    'người giới thiệu',
    '推荐人',
    '推薦人',
    'リファレンス',
    '추천인',
  ],
};

const OWN_LABELS = allCvPdfLabels();

const SECTION_LOOKUP = (() => {
  const map = new Map<string, SectionKind>();
  for (const [kind, aliases] of Object.entries(SECTION_ALIASES) as [
    SectionKind,
    readonly string[],
  ][]) {
    for (const alias of aliases) {
      map.set(alias.toLowerCase(), kind);
    }
    for (const labels of OWN_LABELS) map.set(labels[kind].toLowerCase(), kind);
  }
  return map;
})();

const BULLET_PREFIX_RE = /^(?:[-•●▪◦*▸–—]|\d+[.)])\s+/;
const EMAIL_SEARCH_RE =
  /[A-Za-z0-9][A-Za-z0-9._'+\-]*@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}/;
const PHONE_SEARCH_RE = /(?:\+?\d[\d\s().-]{7,18}\d)/;
const URL_SEARCH_RE = /(?:https?:\/\/|www\.)[^\s<>()|]+/gi;
const KNOWN_SOCIAL_HOST_RE =
  /\b(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|dribbble\.com|kaggle\.com|medium\.com|substack\.com|stackoverflow\.com|leetcode\.com|twitter\.com|x\.com|youtube\.com)\/[^\s<>()|]+/gi;

// Full ISO / DMY dates MUST precede shorter YYYY-MM / YYYY patterns
const DATE_TOKEN =
  '(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?\\s+\\d{4}|\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}\\/\\d{1,2}\\/\\d{4}|\\d{1,2}\\/\\d{4}|\\d{4}-\\d{1,2}|\\d{4}\\.\\d{1,2}|Tháng\\s+\\d{1,2}\\/\\d{4}|\\d{4}年\\d{1,2}月?|\\d{4})';
const PRESENT_TOKEN =
  '(?:Present|Current|Now|Ongoing|Today|Hiện tại|Hiện nay|Nay|現在|至今|현재|재직중)';
const DATE_RANGE_RE = new RegExp(
  `(${DATE_TOKEN})\\s*(?:-|–|—|~|to|until|đến|tới|至|から)\\s*(${DATE_TOKEN}|${PRESENT_TOKEN})`,
  'i'
);

const LABELED_PROFILE_NETWORKS: Array<{
  pattern: RegExp;
  network: string;
  buildUrl: (handle: string) => string;
}> = [
  { pattern: /^github$/i, network: 'GitHub', buildUrl: (h) => `https://github.com/${h}` },
  { pattern: /^linkedin$/i, network: 'LinkedIn', buildUrl: (h) => `https://linkedin.com/in/${h}` },
  { pattern: /^gitlab$/i, network: 'GitLab', buildUrl: (h) => `https://gitlab.com/${h}` },
  { pattern: /^behance$/i, network: 'Behance', buildUrl: (h) => `https://behance.net/${h}` },
  { pattern: /^dribbble$/i, network: 'Dribbble', buildUrl: (h) => `https://dribbble.com/${h}` },
  { pattern: /^kaggle$/i, network: 'Kaggle', buildUrl: (h) => `https://kaggle.com/${h}` },
  { pattern: /^medium$/i, network: 'Medium', buildUrl: (h) => `https://medium.com/@${h}` },
  { pattern: /^substack$/i, network: 'Substack', buildUrl: (h) => `https://${h}.substack.com` },
  { pattern: /^(?:x\s*\/\s*twitter|x|twitter)$/i, network: 'X / Twitter', buildUrl: (h) => `https://x.com/${h}` },
  { pattern: /^youtube$/i, network: 'YouTube', buildUrl: (h) => `https://youtube.com/@${h}` },
  { pattern: /^leetcode$/i, network: 'LeetCode', buildUrl: (h) => `https://leetcode.com/u/${h}` },
  { pattern: /^stack\s*overflow$/i, network: 'Stack Overflow', buildUrl: (h) => `https://stackoverflow.com/users/${h}` },
];

const DEGREE_KEYWORD_RE =
  /\b(?:bachelor|master|doctor|ph\.?d|b\.?s\.?c?|b\.?a\.?|m\.?s\.?c?|m\.?a\.?|m\.?b\.?a|associate|diploma|engineer|cử nhân|kỹ sư|thạc sĩ|tiến sĩ|cao đẳng|bằng)\b/i;
const INSTITUTION_KEYWORD_RE =
  /\b(?:university|college|institute|academy|school|polytechnic|đại học|học viện|cao đẳng|trường)\b/i;

const OWN_TECH_LABELS = [...new Set(OWN_LABELS.map(({ technologies }) => technologies.replace(/[:：]$/, '')))]
  .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
const TECH_LABEL_RE = new RegExp(
  `^(?:${OWN_TECH_LABELS}|Tech Stack|Technologies|Tech|Stack|Tools|Công nghệ|Công cụ[^:：]*)\\s*[:：]\\s*(.+)$`,
  'i'
);

function normalizeInputLines(rawText: string): string[] {
  return rawText
    .replace(/\u200B|\uFEFF/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/g, ''))
    .filter((line) => !isPageChromeLine(line));
}

function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function splitColumns(text: string): string[] {
  return text
    .split(/\s{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function detectHeading(line: string): SectionKind | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 68) return null;

  const isMarkdownHeading = /^#{1,3}\s+/.test(trimmed);
  let candidate = trimmed
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[\d]+\.\s*/, '')
    .replace(/^[-•▪▸*]+\s*/, '')
    .replace(/\*+/g, '')
    .replace(/[:：]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!candidate) return null;
  const direct = SECTION_LOOKUP.get(candidate);
  if (direct) return direct;

  if (!isMarkdownHeading && /[.,;!?]$/.test(trimmed)) return null;

  candidate = candidate.replace(/&/g, 'and');
  for (const [alias, kind] of SECTION_LOOKUP.entries()) {
    if (candidate === alias.replace(/&/g, 'and')) return kind;
  }
  return null;
}

function inferSocialNetwork(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('linkedin.com')) return 'LinkedIn';
  if (lower.includes('github.com')) return 'GitHub';
  if (lower.includes('gitlab.com')) return 'GitLab';
  if (lower.includes('behance.net')) return 'Behance';
  if (lower.includes('dribbble.com')) return 'Dribbble';
  if (lower.includes('kaggle.com')) return 'Kaggle';
  if (lower.includes('medium.com')) return 'Medium';
  if (lower.includes('substack.com')) return 'Substack';
  if (lower.includes('stackoverflow.com')) return 'Stack Overflow';
  if (lower.includes('leetcode.com')) return 'LeetCode';
  if (lower.includes('twitter.com') || lower.includes('x.com')) return 'X / Twitter';
  if (lower.includes('youtube.com')) return 'YouTube';
  return 'Portfolio';
}

function extractHandle(url: string): string {
  const clean = url.replace(/[.,;)]+$/, '').replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1].replace(/^@/, '') : '';
}

function isSocialUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('linkedin.com') ||
    lower.includes('github.com') ||
    lower.includes('gitlab.com') ||
    lower.includes('behance.net') ||
    lower.includes('dribbble.com') ||
    lower.includes('kaggle.com') ||
    lower.includes('medium.com') ||
    lower.includes('substack.com') ||
    lower.includes('stackoverflow.com') ||
    lower.includes('leetcode.com') ||
    lower.includes('twitter.com') ||
    lower.includes('x.com') ||
    lower.includes('youtube.com')
  );
}

function matchLabeledProfileToken(token: string): ProfileEntry | null {
  const m = token.match(/^([A-Za-z][A-Za-z\s/]{1,22}):\s*(.+)$/);
  if (!m) return null;
  const rawNet = m[1].trim();
  const rawHandle = m[2].trim().replace(/^@/, '');
  if (!rawHandle || /\s/.test(rawHandle)) return null;

  for (const spec of LABELED_PROFILE_NETWORKS) {
    if (spec.pattern.test(rawNet)) {
      return {
        id: crypto.randomUUID(),
        network: spec.network,
        username: rawHandle,
        url: spec.buildUrl(rawHandle),
        hidden: false,
      };
    }
  }
  return null;
}

function enrichProfilesWithPdfLinks(
  profiles: ProfileEntry[],
  links: readonly string[] | undefined
): ProfileEntry[] {
  if (!links || links.length === 0) return profiles;
  const httpLinks = [...new Set(links.filter((l) => /^https?:\/\//i.test(l)))];
  if (httpLinks.length === 0) return profiles;

  return profiles.map((p) => {
    const netKey = p.network.toLowerCase().replace(/[^a-z0-9]/g, '');
    const userKey = (p.username || '').toLowerCase().replace(/^@/, '');
    const match = httpLinks.find((link) => {
      const lower = link.toLowerCase();
      if (userKey && lower.includes(userKey) && (!netKey || lower.includes(netKey))) {
        return true;
      }
      return false;
    });
    return match ? { ...p, url: match } : p;
  });
}

function parseHeaderLines(lines: string[], links?: readonly string[]) {
  const cleaned = lines
    .map((l) => stripMarkdownFormatting(l).replace(/^#+\s*/, '').trim())
    .filter(Boolean);

  let email = '';
  let phone = '';
  let website = '';
  let location = '';
  const profiles: ProfileEntry[] = [];
  const seenProfileKeys = new Set<string>();
  const nonContactLines: string[] = [];

  const pushProfile = (entry: ProfileEntry) => {
    const urlKey = entry.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
    const userKey = `${entry.network.toLowerCase()}:${(entry.username || '').toLowerCase()}`;
    if ((urlKey && seenProfileKeys.has(urlKey)) || seenProfileKeys.has(userKey)) return;
    if (urlKey) seenProfileKeys.add(urlKey);
    seenProfileKeys.add(userKey);
    profiles.push(entry);
  };

  for (const line of cleaned) {
    let remainder = line;

    const emailMatch = remainder.match(EMAIL_SEARCH_RE);
    if (emailMatch && !email) {
      email = emailMatch[0];
      remainder = remainder.replace(emailMatch[0], '');
    }

    const urlMatches = [
      ...(remainder.match(URL_SEARCH_RE) || []),
      ...(remainder.match(KNOWN_SOCIAL_HOST_RE) || []),
    ];
    for (const rawUrl of urlMatches) {
      const cleanUrl = rawUrl.replace(/[.,;)]+$/, '');
      const fullUrl = cleanUrl.startsWith('http') ? cleanUrl : `https://${cleanUrl}`;
      if (isSocialUrl(fullUrl)) {
        pushProfile({
          id: crypto.randomUUID(),
          network: inferSocialNetwork(fullUrl),
          username: extractHandle(fullUrl),
          url: fullUrl,
          hidden: false,
        });
      } else if (!website) {
        website = fullUrl;
      }
      remainder = remainder.replace(rawUrl, '');
    }

    const phoneMatch = remainder.match(PHONE_SEARCH_RE);
    if (phoneMatch && !phone && phoneMatch[0].replace(/\D/g, '').length >= 8) {
      phone = phoneMatch[0].trim();
      remainder = remainder.replace(phoneMatch[0], '');
    }

    const tokens = remainder
      .split(/\s{2,}|[|·•]/)
      .map((t) => t.trim())
      .filter(Boolean);

    let extractedLabeledProfile = false;
    const leftoverTokens: string[] = [];
    for (const tok of tokens) {
      const labeled = matchLabeledProfileToken(tok);
      if (labeled) {
        pushProfile(labeled);
        extractedLabeledProfile = true;
      } else {
        leftoverTokens.push(tok);
      }
    }

    const hadContact =
      Boolean(emailMatch) ||
      urlMatches.length > 0 ||
      (Boolean(phoneMatch) && phone.length > 0) ||
      extractedLabeledProfile;

    if (hadContact) {
      for (const tok of leftoverTokens) {
        if (!location && tok.length <= 45 && !/\d{4}/.test(tok)) {
          location = tok;
        }
      }
      continue;
    }

    nonContactLines.push(line);
  }

  let fullName = '';
  let title = '';
  const extraNarrative: string[] = [];

  for (const line of nonContactLines) {
    if (!fullName && line.length <= 65 && !/[.!?]$/.test(line)) {
      fullName = line;
      continue;
    }
    if (!title && line.length <= 100 && !/[.!?]$/.test(line)) {
      title = line;
      continue;
    }
    extraNarrative.push(line);
  }

  return {
    fullName,
    title,
    email,
    phone,
    location,
    website,
    profiles: enrichProfilesWithPdfLinks(profiles, links),
    extraSummary: extraNarrative.join(' '),
  };
}

function parseDateRange(text: string): {
  startDate: string;
  endDate: string | null;
  isCurrentRole: boolean;
  withoutDate: string;
} | null {
  const match = text.match(DATE_RANGE_RE);
  if (!match) return null;
  const startDate = match[1].trim();
  const rawEnd = match[2].trim();
  const isCurrentRole = new RegExp(`^${PRESENT_TOKEN}$`, 'i').test(rawEnd);
  const withoutDate = text
    .replace(match[0], '  ')
    .replace(/[()[\]]/g, ' ')
    .replace(/^[|\-–—·,\s]+|[|\-–—·,\s]+$/g, '')
    .replace(/\s{3,}/g, '  ')
    .trim();
  return {
    startDate,
    endDate: isCurrentRole ? null : rawEnd,
    isCurrentRole,
    withoutDate,
  };
}

function splitRoleAndOrg(headerText: string): { primary: string; secondary: string } {
  const clean = stripMarkdownFormatting(headerText)
    .replace(/^#{1,6}\s+/, '')
    .trim();

  const cols = splitColumns(clean);
  if (cols.length >= 2) {
    return { primary: cols[0], secondary: cols.slice(1).join(' · ') };
  }

  for (const sep of [' — ', ' – ', ' | ', ' @ ', ' - ', ' tại ', ' at ']) {
    const idx = clean.indexOf(sep);
    if (idx > 0) {
      return {
        primary: clean.slice(0, idx).trim(),
        secondary: clean.slice(idx + sep.length).trim(),
      };
    }
  }
  const commaIdx = clean.indexOf(',');
  if (commaIdx > 0) {
    return {
      primary: clean.slice(0, commaIdx).trim(),
      secondary: clean.slice(commaIdx + 1).trim(),
    };
  }
  return { primary: clean, secondary: '' };
}

function looksLikeNewProjectLine(line: string): boolean {
  if (/^###\s+/.test(line)) return true;
  if (URL_SEARCH_RE.test(line)) {
    URL_SEARCH_RE.lastIndex = 0;
    return true;
  }
  return false;
}

function collectBulletLines(
  lines: string[],
  startIndex: number,
  options?: { stopOnProjectUrl?: boolean }
): {
  highlights: string[];
  descriptionLines: string[];
  nextIndex: number;
} {
  const highlights: string[] = [];
  const descriptionLines: string[] = [];
  let i = startIndex;

  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!raw) {
      i++;
      if (i < lines.length) {
        const peek = lines[i].trim();
        if (/^###\s+/.test(peek) || parseDateRange(peek)) {
          break;
        }
      }
      continue;
    }

    if (/^###\s+/.test(raw) || parseDateRange(raw)) {
      break;
    }
    if (options?.stopOnProjectUrl && highlights.length > 0 && looksLikeNewProjectLine(raw)) {
      break;
    }

    if (BULLET_PREFIX_RE.test(raw)) {
      highlights.push(stripMarkdownFormatting(raw.replace(BULLET_PREFIX_RE, '')));
    } else if (highlights.length > 0) {
      const prevHighlight = highlights[highlights.length - 1];
      const prevCompleted = /[.!?]$/.test(prevHighlight);
      // Stop if previous bullet ended as a complete sentence AND next line looks like a standalone entry header
      if (prevCompleted && (splitColumns(raw).length >= 2 || /^[\p{Lu}][^.:!?]{2,55}$/u.test(raw))) {
        break;
      }
      highlights[highlights.length - 1] = `${prevHighlight} ${stripMarkdownFormatting(raw)}`;
    } else {
      descriptionLines.push(stripMarkdownFormatting(raw));
    }
    i++;
  }

  return { highlights, descriptionLines, nextIndex: i };
}

function parseExperienceSection(lines: string[]): ExperienceEntry[] {
  const entries: ExperienceEntry[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    const isSubheading = /^###\s+/.test(line);
    const dateInfo = parseDateRange(line);

    if (isSubheading || dateInfo) {
      let headerLine = line.replace(/^###\s+/, '');
      let parsedDate = dateInfo;

      // Case 1: `### Position — Company` followed by date line
      if (!parsedDate && i + 1 < lines.length) {
        const nextDate = parseDateRange(lines[i + 1].trim());
        if (nextDate) {
          parsedDate = nextDate;
          if (nextDate.withoutDate) {
            headerLine = `${headerLine}  ${nextDate.withoutDate}`;
          }
          i++;
        }
      }

      const bodyHeader = parsedDate ? parsedDate.withoutDate || headerLine : headerLine;
      const splitHead = splitRoleAndOrg(bodyHeader);
      const primary = splitHead.primary;
      let secondary = splitHead.secondary;
      let location = '';

      // Case 2: EzCV 2-line entry (`Position  2025-06-01 – Present` followed by `Company  Location`)
      if (!secondary && i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (
          nextLine &&
          !BULLET_PREFIX_RE.test(nextLine) &&
          !/^###\s+/.test(nextLine) &&
          !parseDateRange(nextLine)
        ) {
          const cols = splitColumns(stripMarkdownFormatting(nextLine));
          if (cols.length >= 2) {
            secondary = cols[0];
            location = cols.slice(1).join(' · ');
            i++;
          } else if (nextLine.length <= 72 && !/[.!?]$/.test(nextLine)) {
            secondary = stripMarkdownFormatting(nextLine);
            i++;
          }
        }
      }

      const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 1);
      if (!secondary && descriptionLines.length > 0) {
        secondary = descriptionLines.shift() || '';
      }

      // Check if secondary has trailing location separated by `  ` or ` | `
      const secCols = splitColumns(secondary);
      if (secCols.length >= 2 && !location) {
        secondary = secCols[0];
        location = secCols.slice(1).join(' · ');
      }

      entries.push({
        id: crypto.randomUUID(),
        company: secondary || primary,
        position: secondary ? primary : 'Role',
        ...(location ? { location } : {}),
        startDate: parsedDate?.startDate || '',
        endDate: parsedDate ? parsedDate.endDate : null,
        isCurrentRole: parsedDate ? parsedDate.isCurrentRole : false,
        highlights: [...descriptionLines, ...highlights].filter(Boolean),
        hidden: false,
      });
      i = nextIndex;
      continue;
    }

    // 2-line header where line 1 is text and line 2 has the date range
    if (i + 1 < lines.length && parseDateRange(lines[i + 1].trim())) {
      const nextDate = parseDateRange(lines[i + 1].trim())!;
      const { primary, secondary } = splitRoleAndOrg(
        nextDate.withoutDate ? `${line}  ${nextDate.withoutDate}` : line
      );
      const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 2);
      entries.push({
        id: crypto.randomUUID(),
        company: secondary || primary,
        position: secondary ? primary : 'Role',
        startDate: nextDate.startDate,
        endDate: nextDate.endDate,
        isCurrentRole: nextDate.isCurrentRole,
        highlights: [...descriptionLines, ...highlights].filter(Boolean),
        hidden: false,
      });
      i = nextIndex;
      continue;
    }

    const { primary, secondary } = splitRoleAndOrg(line);
    const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 1);
    entries.push({
      id: crypto.randomUUID(),
      company: secondary || primary,
      position: secondary ? primary : '',
      startDate: '',
      endDate: null,
      isCurrentRole: false,
      highlights: [...descriptionLines, ...highlights].filter(Boolean),
      hidden: false,
    });
    i = nextIndex;
  }

  return entries;
}

function parseVolunteerSection(lines: string[]): VolunteerEntry[] {
  return parseExperienceSection(lines).map((exp) => ({
    id: crypto.randomUUID(),
    organization: exp.company,
    position: exp.position,
    ...(exp.location ? { location: exp.location } : {}),
    startDate: exp.startDate,
    endDate: exp.endDate,
    isCurrentRole: exp.isCurrentRole,
    highlights: exp.highlights,
    hidden: false,
  }));
}

function splitDegreeAndField(raw: string): { degree: string; field: string } {
  const clean = raw.trim();
  const inMatch = clean.match(/^(.+?)\s+(?:in|chuyên ngành|ngành)\s+(.+)$/i);
  if (inMatch) {
    return { degree: inMatch[1].trim(), field: inMatch[2].trim() };
  }
  const commaIdx = clean.indexOf(',');
  if (commaIdx > 0) {
    return {
      degree: clean.slice(0, commaIdx).trim(),
      field: clean.slice(commaIdx + 1).trim(),
    };
  }
  return { degree: clean, field: '' };
}

function parseEducationSection(lines: string[]): EducationEntry[] {
  const entries: EducationEntry[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    const isSubheading = /^###\s+/.test(line);
    let dateInfo = parseDateRange(line);
    let headerText = dateInfo ? dateInfo.withoutDate : line.replace(/^###\s+/, '');

    // Extract second line if it carries the date range OR institution/GPA companion row
    let companionCols: string[] = [];
    if (i + 1 < lines.length) {
      const nextRaw = lines[i + 1].trim();
      const nextDate = parseDateRange(nextRaw);
      if (nextDate && (!dateInfo || isSubheading)) {
        dateInfo = nextDate;
        if (nextDate.withoutDate) {
          headerText = `${headerText}  ${nextDate.withoutDate}`;
        }
        i++;
      } else if (
        dateInfo &&
        nextRaw &&
        !BULLET_PREFIX_RE.test(nextRaw) &&
        !/^###\s+/.test(nextRaw) &&
        !nextDate
      ) {
        companionCols = splitColumns(stripMarkdownFormatting(nextRaw));
        i++;
      }
    }

    const gpaRe =
      /(?:GPA|Điểm TB|CGPA)\s*[:：]?\s*([0-9]+(?:[.,][0-9]+)?(?:\s*\/\s*[0-9]+(?:[.,][0-9]+)?)?)/i;

    let gpa: string | undefined;
    const extractGpaFromText = (s: string) => {
      const m = s.match(gpaRe);
      if (!m) return s;
      if (!gpa) gpa = m[1].replace(/\s+/g, '');
      return s.replace(m[0], '').replace(/^[·|,:\s]+|[·|,:\s]+$/g, '').trim();
    };

    const cleanHeader = extractGpaFromText(headerText);
    const cleanedCompanion = companionCols.map(extractGpaFromText).filter(Boolean);

    const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 1);

    let segA = cleanHeader;
    let segB = '';
    if (cleanedCompanion.length > 0) {
      segB = cleanedCompanion.join(' · ');
    } else {
      const split = splitRoleAndOrg(cleanHeader);
      segA = split.primary;
      segB = split.secondary;
      if (!segB && descriptionLines.length > 0) {
        segB = descriptionLines.shift() || '';
      }
    }

    let institution = segA;
    let degreeRaw = segB;

    // Smart swap: if segA looks like a degree (e.g. "Bachelor of Science, IT") and segB is a school ("Nha Trang University")
    if (
      segA &&
      segB &&
      ((DEGREE_KEYWORD_RE.test(segA) && !INSTITUTION_KEYWORD_RE.test(segA)) ||
        (INSTITUTION_KEYWORD_RE.test(segB) && !INSTITUTION_KEYWORD_RE.test(segA)))
    ) {
      institution = segB;
      degreeRaw = segA;
    }

    const { degree, field } = splitDegreeAndField(degreeRaw);

    const remainingNotes: string[] = [];
    for (const note of [...descriptionLines, ...highlights]) {
      const cleanedNote = extractGpaFromText(note);
      if (cleanedNote) remainingNotes.push(cleanedNote);
    }

    entries.push({
      id: crypto.randomUUID(),
      institution: institution || cleanHeader,
      degree: degree || 'Degree',
      field,
      startDate: dateInfo?.startDate || '',
      endDate: dateInfo ? dateInfo.endDate : null,
      ...(gpa ? { gpa } : {}),
      highlights: remainingNotes,
      hidden: false,
    });
    i = nextIndex;
  }

  return entries;
}

function parseSkillsSection(lines: string[]): Skill[] {
  const skills: Skill[] = [];
  const uncategorized: string[] = [];

  for (const rawLine of lines) {
    const clean = stripMarkdownFormatting(rawLine.replace(BULLET_PREFIX_RE, '')).trim();
    if (!clean) continue;

    const colonIdx = clean.search(/[:：]/);
    if (colonIdx > 0 && colonIdx < 45) {
      const name = clean.slice(0, colonIdx).trim();
      const rhs = clean.slice(colonIdx + 1).trim();
      const keywords = rhs
        .split(/[,;|•·、，]/)
        .map((k) => k.trim())
        .filter(Boolean);
      if (keywords.length > 0) {
        skills.push({
          id: crypto.randomUUID(),
          name,
          category: 'General',
          keywords,
          hidden: false,
        });
        continue;
      }
    }

    const parts = clean
      .split(/[,;|•·、，]/)
      .map((k) => k.trim())
      .filter(Boolean);
    uncategorized.push(...parts);
  }

  if (uncategorized.length > 0) {
    skills.push({
      id: crypto.randomUUID(),
      name: 'Core Skills',
      category: 'General',
      keywords: [...new Set(uncategorized)],
      hidden: false,
    });
  }

  return skills;
}

function parseProjectsSection(lines: string[]): ProjectEntry[] {
  const entries: ProjectEntry[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!raw) {
      i++;
      continue;
    }

    const cleanTitle = stripMarkdownFormatting(
      raw.replace(/^###\s+/, '').replace(BULLET_PREFIX_RE, '')
    );
    URL_SEARCH_RE.lastIndex = 0;
    const urlMatch = cleanTitle.match(URL_SEARCH_RE);
    const url = urlMatch ? urlMatch[0].replace(/[.,;)]+$/, '') : undefined;
    let name = url
      ? cleanTitle
          .replace(url, '')
          .replace(/[()|\-–—\s]+$/, '')
          .trim()
      : cleanTitle;

    let technologies: string[] = [];
    const parenTech = name.match(/\(([^)]{2,80})\)$/);
    if (parenTech && parenTech[1].includes(',')) {
      technologies = parenTech[1]
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      name = name.slice(0, parenTech.index).trim();
    }

    const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 1, {
      stopOnProjectUrl: true,
    });
    const filteredDesc: string[] = [];
    for (const d of descriptionLines) {
      const techLine = d.match(TECH_LABEL_RE);
      if (techLine) {
        technologies.push(
          ...techLine[1]
            .split(/[,;|•]/)
            .map((t) => t.trim())
            .filter(Boolean)
        );
      } else {
        filteredDesc.push(d);
      }
    }

    entries.push({
      id: crypto.randomUUID(),
      name: name || 'Project',
      description: filteredDesc.join(' '),
      ...(url ? { url } : {}),
      technologies: [...new Set(technologies)],
      highlights,
      hidden: false,
    });
    i = nextIndex;
  }

  return entries;
}

function parseLanguagesSection(lines: string[]): LanguageEntry[] {
  const entries: LanguageEntry[] = [];
  for (const rawLine of lines) {
    const clean = stripMarkdownFormatting(rawLine.replace(BULLET_PREFIX_RE, '')).trim();
    if (!clean) continue;

    // Split on wide gaps / delimiters first, then also split inline "Lang1: Val1 Lang2: Val2" pairs
    const primaryChunks = clean
      .split(/\s{2,}|[;|•]/)
      .map((c) => c.trim())
      .filter(Boolean);

    const chunks: string[] = [];
    for (const pc of primaryChunks) {
      const splitMatches = [
        ...pc.matchAll(/(?:^|\s)((?:Tiếng\s+\p{L}+|[A-ZÀ-Ỵ]\p{L}{1,18})\s*[:：])/gu),
      ];
      if (splitMatches.length >= 2) {
        for (let idx = 0; idx < splitMatches.length; idx++) {
          const start =
            (splitMatches[idx].index ?? 0) +
            splitMatches[idx][0].indexOf(splitMatches[idx][1]);
          const end =
            idx + 1 < splitMatches.length
              ? (splitMatches[idx + 1].index ?? pc.length)
              : pc.length;
          const part = pc.slice(start, end).trim();
          if (part) chunks.push(part);
        }
      } else {
        chunks.push(pc);
      }
    }

    for (const chunk of chunks) {
      const certMatch = chunk.match(
        /\b(IELTS\s*[0-9.]+|TOEIC\s*\d+|TOEFL\s*\d+|JLPT\s*N[1-5]|HSK\s*[1-6]|TOPIK\s*[1-6]|C[12]|B[12]|A[12])\b/i
      );
      const colonIdx = chunk.search(/[:：\-–—]/);
      let language = chunk;
      let levelText = chunk;
      if (colonIdx > 0) {
        language = chunk.slice(0, colonIdx).trim();
        levelText = chunk.slice(colonIdx + 1).trim();
      } else if (certMatch) {
        language = chunk.replace(certMatch[0], '').replace(/[()]/g, '').trim() || chunk;
      }
      entries.push({
        id: crypto.randomUUID(),
        language: language.replace(/[()]/g, '').trim(),
        fluency: mapFluency(levelText),
        ...(certMatch ? { certification: certMatch[1].trim() } : {}),
        hidden: false,
      });
    }
  }
  return entries;
}

function parseCertificationsSection(lines: string[]): CertificationEntry[] {
  const entries: CertificationEntry[] = [];
  const certDateRe =
    /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{1,2}\/\d{4}|\d{4}-\d{2}(?:-\d{2})?|\d{4})\b/i;

  for (let i = 0; i < lines.length; i++) {
    const clean = stripMarkdownFormatting(lines[i].replace(BULLET_PREFIX_RE, '')).trim();
    if (!clean) continue;

    URL_SEARCH_RE.lastIndex = 0;
    const urlMatch = clean.match(URL_SEARCH_RE);
    const dateMatch = clean.match(certDateRe);

    let body = clean;
    if (urlMatch) body = body.replace(urlMatch[0], '').trim();
    if (dateMatch) {
      body = body
        .replace(dateMatch[0], '')
        .replace(/[()[\]]+\s*$/, '')
        .trim();
    }

    // Check if next line is companion `Issuer  Description` row (no date)
    let issuer = '';
    let description = '';
    if (i + 1 < lines.length) {
      const nextClean = stripMarkdownFormatting(lines[i + 1].replace(BULLET_PREFIX_RE, '')).trim();
      if (nextClean && !certDateRe.test(nextClean) && !/^###\s+/.test(nextClean)) {
        const cols = splitColumns(nextClean);
        if (cols.length >= 2) {
          issuer = cols[0];
          description = cols.slice(1).join(' ');
        } else {
          issuer = nextClean;
        }
        i++;
      }
    }

    let title = body;
    if (!issuer) {
      // Split title vs issuer only on unambiguous delimiters (`  `, ` — `, ` | `, ` @ `)
      const cols = splitColumns(body);
      if (cols.length >= 2) {
        title = cols[0];
        issuer = cols.slice(1).join(' · ');
      } else {
        for (const sep of [' — ', ' – ', ' | ', ' @ ']) {
          const idx = body.indexOf(sep);
          if (idx > 0) {
            title = body.slice(0, idx).trim();
            issuer = body.slice(idx + sep.length).trim();
            break;
          }
        }
      }
    }

    entries.push({
      id: crypto.randomUUID(),
      title: title || clean,
      issuer,
      date: dateMatch ? dateMatch[1] : '',
      ...(urlMatch ? { url: urlMatch[0] } : {}),
      ...(description ? { description } : {}),
      hidden: false,
    });
  }
  return entries;
}

function parseAwardsSection(lines: string[]): AwardEntry[] {
  return parseCertificationsSection(lines).map((cert) => ({
    id: crypto.randomUUID(),
    title: cert.title,
    awarder: cert.issuer,
    date: cert.date,
    ...(cert.url ? { url: cert.url } : {}),
    ...(cert.description ? { description: cert.description } : {}),
    hidden: false,
  }));
}

function parseInterestsSection(lines: string[]): InterestEntry[] {
  const keywords = lines
    .map((l) => stripMarkdownFormatting(l.replace(BULLET_PREFIX_RE, '')).trim())
    .filter(Boolean)
    .flatMap((l) => l.split(/[,;|•、，]/))
    .map((k) => k.trim())
    .filter(Boolean);

  if (keywords.length === 0) return [];
  return [
    {
      id: crypto.randomUUID(),
      name: 'Interests',
      keywords: [...new Set(keywords)],
      hidden: false,
    },
  ];
}

function parseReferencesSection(lines: string[]): ReferenceEntry[] {
  const entries: ReferenceEntry[] = [];
  for (const rawLine of lines) {
    const clean = stripMarkdownFormatting(rawLine.replace(BULLET_PREFIX_RE, '')).trim();
    if (!clean) continue;
    const emailMatch = clean.match(EMAIL_SEARCH_RE);
    let body = clean;
    if (emailMatch) body = body.replace(emailMatch[0], '').trim();
    const { primary, secondary } = splitRoleAndOrg(body);
    entries.push({
      id: crypto.randomUUID(),
      name: primary,
      position: secondary || 'Reference',
      company: '',
      ...(emailMatch ? { email: emailMatch[0] } : {}),
      hidden: false,
    });
  }
  return entries;
}

export function parseResumeText(
  rawText: string,
  rawOptions?: {
    fallbackTitle?: string;
    sourceFormat?: 'pdf' | 'docx' | 'markdown' | 'text';
    links?: readonly string[];
  }
): ImportedCvDraft {
  const options = rawOptions && {
    ...rawOptions,
    fallbackTitle: rawOptions.fallbackTitle && cleanText(rawOptions.fallbackTitle),
    links: rawOptions.links?.map(cleanText),
  };
  const lines = normalizeInputLines(cleanText(rawText));
  const nonEmptyCount = lines.filter((l) => l.trim().length > 0).length;
  if (nonEmptyCount === 0) {
    throw new CvImportError('EMPTY_TEXT', 'Resume text is empty');
  }

  const headerLines: string[] = [];
  const sectionBuckets = new Map<SectionKind, string[]>();
  let currentSection: SectionKind | null = null;

  for (const line of lines) {
    const heading = detectHeading(line);
    if (heading) {
      currentSection = heading;
      if (!sectionBuckets.has(heading)) {
        sectionBuckets.set(heading, []);
      }
      continue;
    }
    if (currentSection === null) {
      headerLines.push(line);
    } else {
      sectionBuckets.get(currentSection)!.push(line);
    }
  }

  const header = parseHeaderLines(headerLines, options?.links);
  const warnings: string[] = [];
  const detectedLanguage = detectCvLanguage(rawText);

  let summary = (sectionBuckets.get('summary') || [])
    .map((l) => stripMarkdownFormatting(l))
    .filter(Boolean)
    .join('\n')
    .trim();

  const objective = (sectionBuckets.get('objective') || [])
    .map((l) => stripMarkdownFormatting(l))
    .filter(Boolean)
    .join('\n')
    .trim();

  if (!summary && header.extraSummary) {
    summary = header.extraSummary;
  }

  if (sectionBuckets.size === 0) {
    warnings.push('low_structure');
    const fallbackBody = lines
      .map((l) => stripMarkdownFormatting(l).trim())
      .filter(Boolean)
      .join('\n');
    if (fallbackBody) {
      summary = fallbackBody;
    }
  }

  const content = sanitizeImportedCvContent({
    personalInfo: {
      fullName: header.fullName,
      title: header.title,
      email: header.email,
      phone: header.phone,
      location: header.location,
      website: header.website,
      summary,
      objective,
    },
    profiles: header.profiles,
    experience: parseExperienceSection(sectionBuckets.get('experience') || []),
    education: parseEducationSection(sectionBuckets.get('education') || []),
    skills: parseSkillsSection(sectionBuckets.get('skills') || []),
    projects: parseProjectsSection(sectionBuckets.get('projects') || []),
    languages: parseLanguagesSection(sectionBuckets.get('languages') || []),
    certifications: parseCertificationsSection(sectionBuckets.get('certifications') || []),
    awards: parseAwardsSection(sectionBuckets.get('awards') || []),
    volunteer: parseVolunteerSection(sectionBuckets.get('volunteer') || []),
    interests: parseInterestsSection(sectionBuckets.get('interests') || []),
    references: parseReferencesSection(sectionBuckets.get('references') || []),
  });

  const review = reviewImportedCv(content, lines, {
    isHeading: (line) => detectHeading(line) !== null,
  });

  const title =
    (content.personalInfo.fullName ? `${content.personalInfo.fullName} CV` : '') ||
    options?.fallbackTitle ||
    'Imported CV';

  return {
    title,
    templateId: 'harvard-ats-clean',
    designConfig: {
      paperSize: 'a4',
      fontSize: 10.5,
      lineHeight: 0.62,
      marginMm: 16,
      documentLanguage: detectedLanguage,
    },
    content,
    sourceFormat: options?.sourceFormat || 'text',
    detectedLanguage,
    warnings,
    review,
  };
}
