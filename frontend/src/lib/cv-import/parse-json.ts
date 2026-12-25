/**
 * @file parse-json.ts
 * @description Parses EzCV native JSON exports, raw CvContent payloads, and standard JSON Resume files.
 */

import type { DesignConfig } from '../../contracts/cv.contract.ts';
import type { AppLocale } from '../../i18n/locales.ts';
import {
  cleanText,
  CvImportError,
  detectCvLanguage,
  sanitizeImportedCvContent,
  type ImportedCvDraft,
} from './normalize-cv.ts';
import { readLanguageLevel, withoutKnownLevel } from './parse-languages.ts';

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function asString(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

function asStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => (typeof x === 'string' ? x.trim() : String(x ?? '').trim())).filter(Boolean);
}

function resolveDocLangFromDesign(
  designConfig: DesignConfig | undefined,
  rawText: string
): AppLocale {
  const lang = designConfig?.documentLanguage;
  if (lang && lang !== 'auto') {
    return lang;
  }
  return detectCvLanguage(rawText);
}

export function parseJsonResume(rawText: string, rawFallbackTitle?: string): ImportedCvDraft {
  const fallbackTitle = rawFallbackTitle && cleanText(rawFallbackTitle);
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new CvImportError('EMPTY_TEXT', 'JSON input is empty');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed, (_key, value: unknown) => (typeof value === 'string' ? cleanText(value) : value));
  } catch {
    throw new CvImportError('INVALID_JSON', 'Invalid JSON syntax');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new CvImportError('INVALID_JSON', 'Unrecognized JSON resume format');
  }

  const obj = parsed as Record<string, unknown>;

  // 1. Native EzCV full document export ({ content: { personalInfo, ... }, title, templateId, designConfig })
  if (obj.content && typeof obj.content === 'object' && !Array.isArray(obj.content)) {
    const inner = obj.content as Record<string, unknown>;
    if (inner.personalInfo && typeof inner.personalInfo === 'object') {
      const content = sanitizeImportedCvContent(inner);
      const designConfig =
        obj.designConfig && typeof obj.designConfig === 'object' && !Array.isArray(obj.designConfig)
          ? (obj.designConfig as DesignConfig)
          : undefined;
      const detectedLanguage = resolveDocLangFromDesign(designConfig, trimmed);
      const title =
        asString(obj.title) ||
        (content.personalInfo.fullName ? `${content.personalInfo.fullName} CV` : '') ||
        fallbackTitle ||
        'Imported Resume';

      return {
        title,
        templateId: asString(obj.templateId) || 'harvard-ats-clean',
        ...(designConfig ? { designConfig } : {}),
        content,
        sourceFormat: 'ezcv-json',
        detectedLanguage,
        warnings: [],
      };
    }
  }

  // 2. Raw CvContent object ({ personalInfo, experience, ... })
  if (obj.personalInfo && typeof obj.personalInfo === 'object' && !Array.isArray(obj.personalInfo)) {
    const content = sanitizeImportedCvContent(obj);
    const detectedLanguage = detectCvLanguage(trimmed);
    const title =
      (content.personalInfo.fullName ? `${content.personalInfo.fullName} CV` : '') ||
      fallbackTitle ||
      'Imported Resume';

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
      sourceFormat: 'ezcv-json',
      detectedLanguage,
      warnings: [],
    };
  }

  // 3. Standard JSON Resume schema ({ basics, work, education, skills, projects, languages, ... })
  if (obj.basics && typeof obj.basics === 'object' && !Array.isArray(obj.basics)) {
    const basics = asRecord(obj.basics);
    const locationRec = asRecord(basics.location);
    const location =
      [asString(locationRec.city), asString(locationRec.region || locationRec.countryCode)]
        .filter(Boolean)
        .join(', ') || asString(basics.location);

    const workRaw = Array.isArray(obj.work) ? obj.work : [];
    const eduRaw = Array.isArray(obj.education) ? obj.education : [];
    const skillsRaw = Array.isArray(obj.skills) ? obj.skills : [];
    const projectsRaw = Array.isArray(obj.projects) ? obj.projects : [];
    const langsRaw = Array.isArray(obj.languages) ? obj.languages : [];
    const certsRaw = Array.isArray(obj.certificates) ? obj.certificates : [];
    const awardsRaw = Array.isArray(obj.awards) ? obj.awards : [];
    const volunteerRaw = Array.isArray(obj.volunteer) ? obj.volunteer : [];
    const interestsRaw = Array.isArray(obj.interests) ? obj.interests : [];
    const refsRaw = Array.isArray(obj.references) ? obj.references : [];

    const mapped = {
      personalInfo: {
        fullName: asString(basics.name),
        title: asString(basics.label),
        email: asString(basics.email),
        phone: asString(basics.phone),
        location,
        website: asString(basics.url || basics.website),
        summary: asString(basics.summary),
        avatar: asString(basics.image),
      },
      profiles: Array.isArray(basics.profiles)
        ? basics.profiles.map((p) => {
            const rec = asRecord(p);
            return {
              id: crypto.randomUUID(),
              network: asString(rec.network) || 'Profile',
              username: asString(rec.username),
              url: asString(rec.url),
              hidden: false,
            };
          })
        : [],
      experience: workRaw.map((w) => {
        const rec = asRecord(w);
        const highlights = asStringArray(rec.highlights);
        const summary = asString(rec.summary);
        if (highlights.length === 0 && summary) highlights.push(summary);
        return {
          id: crypto.randomUUID(),
          company: asString(rec.name || rec.company),
          position: asString(rec.position),
          location: asString(rec.location),
          startDate: asString(rec.startDate),
          endDate: asString(rec.endDate) || null,
          isCurrentRole: !asString(rec.endDate),
          highlights,
          hidden: false,
        };
      }),
      education: eduRaw.map((e) => {
        const rec = asRecord(e);
        return {
          id: crypto.randomUUID(),
          institution: asString(rec.institution),
          degree: asString(rec.studyType),
          field: asString(rec.area),
          startDate: asString(rec.startDate),
          endDate: asString(rec.endDate) || null,
          gpa: asString(rec.score),
          highlights: asStringArray(rec.courses),
          hidden: false,
        };
      }),
      skills: skillsRaw.map((s) => {
        const rec = asRecord(s);
        return {
          id: crypto.randomUUID(),
          name: asString(rec.name),
          category: asString(rec.level) || 'General',
          keywords: asStringArray(rec.keywords),
          hidden: false,
        };
      }),
      projects: projectsRaw.map((p) => {
        const rec = asRecord(p);
        return {
          id: crypto.randomUUID(),
          name: asString(rec.name),
          description: asString(rec.description),
          url: asString(rec.url),
          technologies: asStringArray(rec.keywords || rec.roles),
          highlights: asStringArray(rec.highlights),
          hidden: false,
        };
      }),
      languages: langsRaw.map((l) => {
        const rec = asRecord(l);
        return {
          id: crypto.randomUUID(),
          language: asString(rec.language),
          ...readLanguageLevel(asString(rec.fluency)),
          hidden: false,
        };
      }),
      certifications: certsRaw.map((c) => {
        const rec = asRecord(c);
        return {
          id: crypto.randomUUID(),
          title: asString(rec.name),
          issuer: asString(rec.issuer),
          date: asString(rec.date),
          url: asString(rec.url),
          hidden: false,
        };
      }),
      awards: awardsRaw.map((a) => {
        const rec = asRecord(a);
        return {
          id: crypto.randomUUID(),
          title: asString(rec.title),
          awarder: asString(rec.awarder),
          date: asString(rec.date),
          description: asString(rec.summary),
          hidden: false,
        };
      }),
      volunteer: volunteerRaw.map((v) => {
        const rec = asRecord(v);
        const highlights = asStringArray(rec.highlights);
        const summary = asString(rec.summary);
        if (highlights.length === 0 && summary) highlights.push(summary);
        return {
          id: crypto.randomUUID(),
          organization: asString(rec.organization),
          position: asString(rec.position),
          startDate: asString(rec.startDate),
          endDate: asString(rec.endDate) || null,
          isCurrentRole: !asString(rec.endDate),
          url: asString(rec.url),
          highlights,
          hidden: false,
        };
      }),
      interests: interestsRaw.map((i) => {
        const rec = asRecord(i);
        return {
          id: crypto.randomUUID(),
          name: asString(rec.name),
          keywords: asStringArray(rec.keywords),
          hidden: false,
        };
      }),
      references: refsRaw.map((r) => {
        const rec = asRecord(r);
        return {
          id: crypto.randomUUID(),
          name: asString(rec.name),
          position: asString(rec.position),
          company: asString(rec.company),
          description: asString(rec.reference),
          hidden: false,
        };
      }),
    };

    const content = sanitizeImportedCvContent(mapped);
    const detectedLanguage = detectCvLanguage(trimmed);
    const title =
      (content.personalInfo.fullName ? `${content.personalInfo.fullName} CV` : '') ||
      fallbackTitle ||
      'Imported Resume';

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
      sourceFormat: 'json-resume',
      detectedLanguage,
      warnings: [],
      languagesWithoutLevel: withoutKnownLevel(mapped.languages),
    };
  }

  throw new CvImportError('INVALID_JSON', 'Unrecognized JSON resume format');
}
