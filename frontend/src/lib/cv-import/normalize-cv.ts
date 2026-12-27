/**
 * @file normalize-cv.ts
 * @description Shared CV import error types, schema sanitizers, and language detection.
 * Ensures any imported CV content strictly conforms to both frontend Zod contracts
 * and backend `resume-content.schema.json`.
 */

import type {
  AwardEntry,
  CertificationEntry,
  CvContent,
  DesignConfig,
  EducationEntry,
  Gender,
  ExperienceEntry,
  InterestEntry,
  LanguageEntry,
  ProfileEntry,
  ProjectEntry,
  ReferenceEntry,
  Skill,
  VolunteerEntry,
} from '../../contracts/cv.contract.ts';
import type { AppLocale } from '../../i18n/locales.ts';
import { hasContent } from '../cv-entries.ts';
import type { ImportReview } from './review-import.ts';

export type CvImportErrorCode =
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FORMAT'
  | 'INVALID_JSON'
  | 'PDF_EMPTY_TEXT'
  | 'DOCX_INVALID'
  | 'EMPTY_TEXT';

export class CvImportError extends Error {
  readonly code: CvImportErrorCode;

  constructor(code: CvImportErrorCode, message: string) {
    super(message);
    this.name = 'CvImportError';
    this.code = code;
  }
}

export interface ImportedCvDraft {
  title: string;
  templateId: string;
  designConfig?: DesignConfig;
  content: CvContent;
  sourceFormat:
    | 'ezcv-json'
    | 'ezcv-pdf'
    | 'json-resume'
    | 'pdf'
    | 'docx'
    | 'markdown'
    | 'text';
  detectedLanguage: AppLocale;
  warnings: string[];
  review?: ImportReview;
  /** Languages whose level is not known: the CV needs one, so the person has to look at it. */
  languagesWithoutLevel?: string[];
}

const UUID_PATTERN =
  /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;

const EMAIL_PATTERN =
  /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

/** Without what the database refuses: NUL, and halves of a character, which some PDFs and tools leave. */
export function cleanText(raw: string): string {
  return raw.replace(/\0/g, '').replace(/\p{Surrogate}/gu, '');
}

export function ensureUuid(raw?: unknown): string {
  if (typeof raw === 'string' && UUID_PATTERN.test(raw.trim())) {
    return raw.trim();
  }
  return crypto.randomUUID();
}

export function sanitizeEmail(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return EMAIL_PATTERN.test(trimmed) ? trimmed : '';
}

/** The level that the words say, if they say one that is known. */
export function findFluency(raw: unknown): LanguageEntry['fluency'] | undefined {
  const s = String(raw || '').toLowerCase();
  if (
    s.includes('native') ||
    s.includes('bilingual') ||
    s.includes('mother') ||
    s.includes('bản ngữ') ||
    s.includes('母語') ||
    s.includes('母语') ||
    s.includes('ネイティブ') ||
    s.includes('모국어')
  ) {
    return 'native';
  }
  if (
    s.includes('fluent') ||
    s.includes('c2') ||
    s.includes('c1') ||
    s.includes('thành thạo') ||
    s.includes('trôi chảy') ||
    s.includes('流暢') ||
    s.includes('流畅') ||
    s.includes('流利') ||
    s.includes('유창')
  ) {
    return 'fluent';
  }
  if (
    s.includes('elementary') ||
    s.includes('basic') ||
    s.includes('beginner') ||
    s.includes('a1') ||
    s.includes('a2') ||
    s.includes('cơ bản') ||
    s.includes('sơ cấp') ||
    s.includes('初級') ||
    s.includes('初级') ||
    s.includes('초급')
  ) {
    return 'elementary';
  }
  if (
    s.includes('intermediate') ||
    s.includes('conversational') ||
    s.includes('b1') ||
    s.includes('trung cấp') ||
    s.includes('giao tiếp') ||
    s.includes('中級') ||
    s.includes('中级') ||
    s.includes('日常') ||
    s.includes('중급')
  ) {
    return 'intermediate';
  }
  return ['professional', 'business', 'b2', 'ビジネス', '商务', '商務', '비즈니스'].some((word) => s.includes(word)) ? 'professional' : undefined;
}

export function detectCvLanguage(text: string): AppLocale {
  if (!text) return 'en';
  if (/[\uac00-\ud7af\u1100-\u11ff]/.test(text)) {
    return 'ko';
  }
  if (/[\u3040-\u30ff\u31f0-\u31ff]/.test(text)) {
    return 'ja';
  }
  if (/[\u4e00-\u9fff]/.test(text)) {
    // Distinguish Traditional Chinese common markers from Simplified Chinese
    const tradMatches = (text.match(/[繁體歷經學業專證語言國開發設計]/g) || []).length;
    const simpMatches = (text.match(/[简体历经学业专证语言国开发设计]/g) || []).length;
    return tradMatches > simpMatches ? 'zh-TW' : 'zh-CN';
  }
  const viChars =
    text.match(
      /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/g
    ) || [];
  if (
    viChars.length >= 2 ||
    /\b(kinh nghiệm|học vấn|kỹ năng|dự án|người tham chiếu|hiện tại|ứng tuyển)\b/i.test(text)
  ) {
    return 'vi';
  }
  return 'en';
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function asString(raw: unknown, fallback = ''): string {
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  return fallback;
}

function asOptionalString(raw: unknown): string | undefined {
  const s = asString(raw);
  return s ? s : undefined;
}

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : asString(item)))
    .filter(Boolean);
}

function normalizeUrlKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

function extractHandle(rawUrl: string): string {
  const clean = rawUrl.trim().replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1].replace(/^@/, '') : '';
}

function isSkillProficiency(raw: unknown): raw is Skill['proficiency'] {
  return raw === 'beginner' || raw === 'intermediate' || raw === 'advanced' || raw === 'expert';
}

function isGender(raw: unknown): raw is Gender {
  return raw === 'male' || raw === 'female' || raw === 'other';
}

/** What the pages of a CV print comes back as it was, also an entry that is only half filled in. */
export function sanitizeImportedCvContent(raw: unknown): CvContent {
  const root = asRecord(raw);
  const pi = asRecord(root.personalInfo);

  const legacyLinkedin = asString(pi.linkedin);
  const legacyGithub = asString(pi.github);

  const profilesRaw = Array.isArray(root.profiles) ? root.profiles : [];
  const profiles: ProfileEntry[] = profilesRaw
    .map((item): ProfileEntry | null => {
      const rec = asRecord(item);
      const url = asString(rec.url);
      const network = asString(rec.network, url ? 'Profile' : '');
      if (!network && !url) return null;
      return {
        id: ensureUuid(rec.id),
        network: network || 'Profile',
        ...(asOptionalString(rec.username) ? { username: asOptionalString(rec.username) } : {}),
        url,
        ...(asOptionalString(rec.icon) ? { icon: asOptionalString(rec.icon) } : {}),
        hidden: Boolean(rec.hidden),
      };
    })
    .filter((item): item is ProfileEntry => item !== null);

  const seenUrls = new Set(profiles.map((p) => (p.url ? normalizeUrlKey(p.url) : '')).filter(Boolean));
  const seenNetUser = new Set(
    profiles.map((p) => `${p.network.toLowerCase()}:${(p.username || '').toLowerCase()}`)
  );

  const pushLegacyProfile = (network: string, rawVal: string) => {
    if (!rawVal) return;
    const normalizedUrl = rawVal.startsWith('http') ? rawVal : `https://${rawVal}`;
    const urlKey = normalizeUrlKey(normalizedUrl);
    const username = extractHandle(normalizedUrl);
    const netUserKey = `${network.toLowerCase()}:${username.toLowerCase()}`;
    if (seenUrls.has(urlKey) || (username && seenNetUser.has(netUserKey))) return;
    seenUrls.add(urlKey);
    if (username) seenNetUser.add(netUserKey);
    profiles.push({
      id: crypto.randomUUID(),
      network,
      ...(username ? { username } : {}),
      url: normalizedUrl,
      hidden: false,
    });
  };

  pushLegacyProfile('LinkedIn', legacyLinkedin);
  pushLegacyProfile('GitHub', legacyGithub);

  const experienceRaw = Array.isArray(root.experience) ? root.experience : [];
  const experience: ExperienceEntry[] = experienceRaw
    .map((item): ExperienceEntry => {
      const rec = asRecord(item);
      const company = asString(rec.company);
      const position = asString(rec.position);
      const highlights = asStringArray(rec.highlights);
      const endDateRaw = rec.endDate === null ? null : asOptionalString(rec.endDate) ?? null;
      return {
        id: ensureUuid(rec.id),
        company,
        position,
        ...(asOptionalString(rec.location) ? { location: asOptionalString(rec.location) } : {}),
        startDate: asString(rec.startDate),
        endDate: endDateRaw,
        isCurrentRole: Boolean(rec.isCurrentRole),
        highlights,
        hidden: Boolean(rec.hidden),
      };
    })
    .filter(hasContent);

  const educationRaw = Array.isArray(root.education) ? root.education : [];
  const education: EducationEntry[] = educationRaw
    .map((item): EducationEntry => {
      const rec = asRecord(item);
      const institution = asString(rec.institution);
      const degree = asString(rec.degree);
      const field = asString(rec.field);
      const highlights = asStringArray(rec.highlights);
      const endDateRaw = rec.endDate === null ? null : asOptionalString(rec.endDate) ?? null;
      return {
        id: ensureUuid(rec.id),
        institution,
        degree,
        field,
        startDate: asString(rec.startDate),
        endDate: endDateRaw,
        ...(asOptionalString(rec.gpa) ? { gpa: asOptionalString(rec.gpa) } : {}),
        highlights,
        hidden: Boolean(rec.hidden),
      };
    })
    .filter(hasContent);

  const skillsRaw = Array.isArray(root.skills) ? root.skills : [];
  const skills: Skill[] = skillsRaw
    .map((item): Skill | null => {
      const rec = asRecord(item);
      const name = asString(rec.name);
      const keywords = asStringArray(rec.keywords);
      if (!name && keywords.length === 0) return null;
      const level =
        typeof rec.level === 'number' && Number.isFinite(rec.level) && rec.level >= 0 && rec.level <= 5
          ? rec.level
          : undefined;
      return {
        id: ensureUuid(rec.id),
        name,
        category: asString(rec.category, 'General') || 'General',
        ...(isSkillProficiency(rec.proficiency) ? { proficiency: rec.proficiency } : {}),
        ...(level !== undefined ? { level } : {}),
        keywords,
        hidden: Boolean(rec.hidden),
      };
    })
    .filter((item): item is Skill => item !== null);

  const projectsRaw = Array.isArray(root.projects) ? root.projects : [];
  const projects: ProjectEntry[] = projectsRaw
    .map((item): ProjectEntry => {
      const rec = asRecord(item);
      const name = asString(rec.name);
      const description = asString(rec.description);
      const technologies = asStringArray(rec.technologies);
      const highlights = asStringArray(rec.highlights);
      return {
        id: ensureUuid(rec.id),
        name,
        description,
        ...(asOptionalString(rec.url) ? { url: asOptionalString(rec.url) } : {}),
        ...(asOptionalString(rec.sourceUrl) ? { sourceUrl: asOptionalString(rec.sourceUrl) } : {}),
        technologies,
        highlights,
        hidden: Boolean(rec.hidden),
      };
    })
    .filter(hasContent);

  const languagesRaw = Array.isArray(root.languages) ? root.languages : [];
  const languages: LanguageEntry[] = languagesRaw
    .map((item): LanguageEntry | null => {
      const rec = asRecord(item);
      const language = asString(rec.language);
      if (!language) return null;
      return {
        id: ensureUuid(rec.id),
        language,
        fluency: findFluency(rec.fluency) ?? 'professional',
        ...(asOptionalString(rec.certification)
          ? { certification: asOptionalString(rec.certification) }
          : {}),
        hidden: Boolean(rec.hidden),
      };
    })
    .filter((item): item is LanguageEntry => item !== null);

  const certificationsRaw = Array.isArray(root.certifications) ? root.certifications : [];
  const certifications: CertificationEntry[] = certificationsRaw
    .map((item): CertificationEntry => {
      const rec = asRecord(item);
      const title = asString(rec.title);
      return {
        id: ensureUuid(rec.id),
        title,
        issuer: asString(rec.issuer),
        date: asString(rec.date),
        ...(asOptionalString(rec.url) ? { url: asOptionalString(rec.url) } : {}),
        ...(asOptionalString(rec.description)
          ? { description: asOptionalString(rec.description) }
          : {}),
        hidden: Boolean(rec.hidden),
      };
    })
    .filter(hasContent);

  const awardsRaw = Array.isArray(root.awards) ? root.awards : [];
  const awards: AwardEntry[] = awardsRaw
    .map((item): AwardEntry | null => {
      const rec = asRecord(item);
      const title = asString(rec.title);
      if (!title) return null;
      return {
        id: ensureUuid(rec.id),
        title,
        awarder: asString(rec.awarder),
        date: asString(rec.date),
        ...(asOptionalString(rec.url) ? { url: asOptionalString(rec.url) } : {}),
        ...(asOptionalString(rec.description)
          ? { description: asOptionalString(rec.description) }
          : {}),
        hidden: Boolean(rec.hidden),
      };
    })
    .filter((item): item is AwardEntry => item !== null);

  const interestsRaw = Array.isArray(root.interests) ? root.interests : [];
  const interests: InterestEntry[] = interestsRaw
    .map((item): InterestEntry | null => {
      const rec = asRecord(item);
      const name = asString(rec.name);
      const keywords = asStringArray(rec.keywords);
      if (!name && keywords.length === 0) return null;
      return {
        id: ensureUuid(rec.id),
        name,
        keywords,
        hidden: Boolean(rec.hidden),
      };
    })
    .filter((item): item is InterestEntry => item !== null);

  const volunteerRaw = Array.isArray(root.volunteer) ? root.volunteer : [];
  const volunteer: VolunteerEntry[] = volunteerRaw
    .map((item): VolunteerEntry | null => {
      const rec = asRecord(item);
      const organization = asString(rec.organization);
      const position = asString(rec.position);
      const highlights = asStringArray(rec.highlights);
      if (!organization && !position && highlights.length === 0) return null;
      const endDateRaw = rec.endDate === null ? null : asOptionalString(rec.endDate) ?? null;
      return {
        id: ensureUuid(rec.id),
        organization,
        position,
        ...(asOptionalString(rec.location) ? { location: asOptionalString(rec.location) } : {}),
        startDate: asString(rec.startDate),
        endDate: endDateRaw,
        isCurrentRole: Boolean(rec.isCurrentRole),
        ...(asOptionalString(rec.url) ? { url: asOptionalString(rec.url) } : {}),
        highlights,
        hidden: Boolean(rec.hidden),
      };
    })
    .filter((item): item is VolunteerEntry => item !== null);

  const referencesRaw = Array.isArray(root.references) ? root.references : [];
  const references: ReferenceEntry[] = referencesRaw
    .map((item): ReferenceEntry | null => {
      const rec = asRecord(item);
      const name = asString(rec.name);
      const position = asString(rec.position);
      const company = asString(rec.company);
      if (!name && !position && !company) return null;
      return {
        id: ensureUuid(rec.id),
        name,
        position,
        company,
        ...(asOptionalString(rec.email) ? { email: asOptionalString(rec.email) } : {}),
        ...(asOptionalString(rec.phone) ? { phone: asOptionalString(rec.phone) } : {}),
        ...(asOptionalString(rec.description)
          ? { description: asOptionalString(rec.description) }
          : {}),
        hidden: Boolean(rec.hidden),
      };
    })
    .filter((item): item is ReferenceEntry => item !== null);

  return {
    personalInfo: {
      fullName: asString(pi.fullName),
      title: asString(pi.title),
      email: sanitizeEmail(pi.email),
      ...(asOptionalString(pi.phone) ? { phone: asOptionalString(pi.phone) } : {}),
      ...(asOptionalString(pi.location) ? { location: asOptionalString(pi.location) } : {}),
      ...(asOptionalString(pi.website) ? { website: asOptionalString(pi.website) } : {}),
      ...(asOptionalString(pi.summary) ? { summary: asOptionalString(pi.summary) } : {}),
      ...(asOptionalString(pi.objective) ? { objective: asOptionalString(pi.objective) } : {}),
      ...(asOptionalString(pi.avatar) ? { avatar: asOptionalString(pi.avatar) } : {}),
      ...(asOptionalString(pi.dateOfBirth) ? { dateOfBirth: asOptionalString(pi.dateOfBirth) } : {}),
      ...(isGender(pi.gender) ? { gender: pi.gender } : {}),
    },
    profiles,
    experience,
    education,
    skills,
    projects,
    languages,
    certifications,
    awards,
    interests,
    volunteer,
    references,
  };
}
