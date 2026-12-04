/**
 * @file inline-field-binding.ts
 * @description Pure two-way field value reader, immutable updater, and editor selection mapper
 * for inline PDF editing across all 12 CV sections, header, summary, and section titles.
 */

import type { CvDetail, DesignConfig } from '../../../contracts/cv.contract.ts';
import type { PageMapFieldTarget } from '../../../lib/pdf-engine/page-map.ts';
import {
  skillEntryId,
  type EditorSelection,
  type ListSectionId,
} from './editor-selection.ts';

export type HighlightSectionId = 'experience' | 'education' | 'projects' | 'volunteer';

const HIGHLIGHT_SECTIONS = new Set<string>(['experience', 'education', 'projects', 'volunteer']);

const LIST_SECTIONS = new Set<ListSectionId>([
  'profiles',
  'experience',
  'education',
  'skills',
  'projects',
  'languages',
  'awards',
  'certifications',
  'interests',
  'volunteer',
  'references',
]);

const DEFAULT_DESIGN_BASE: DesignConfig = {
  paperSize: 'a4',
  fontSize: 10.5,
  lineHeight: 0.62,
  marginMm: 16,
};

export function isHighlightSection(sectionId: string): sectionId is HighlightSectionId {
  return HIGHLIGHT_SECTIONS.has(sectionId);
}

export function formatInlineSkillOrInterest(name: string, keywords?: string[]): string {
  const cleanKeywords = (keywords ?? []).map((k) => k.trim()).filter(Boolean);
  const trimmedName = name.trim();
  if (trimmedName && cleanKeywords.length > 0) {
    return `${trimmedName}: ${cleanKeywords.join(', ')}`;
  }
  if (trimmedName) return trimmedName;
  return cleanKeywords.join(', ');
}

export function parseInlineSkillOrInterest(raw: string): { name: string; keywords: string[] } {
  const colonIdx = raw.indexOf(':');
  if (colonIdx === -1) {
    return { name: raw.trim(), keywords: [] };
  }
  const name = raw.slice(0, colonIdx).trim();
  const rest = raw.slice(colonIdx + 1);
  const keywords = rest
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  return { name, keywords };
}

export function parseCommaList(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function findSkillIndex(cv: CvDetail, itemId: string): number {
  return cv.content.skills.findIndex((sk, idx) => skillEntryId(sk, idx) === itemId);
}

function matchItemId<T extends { id?: string }>(item: T, idx: number, itemId: string): boolean {
  return (item.id || String(idx)) === itemId;
}

/**
 * Reads the current plain-text representation of a PDF field target for inline editing.
 */
export function readInlineFieldValue(
  cv: CvDetail,
  target: PageMapFieldTarget,
  sectionLabels: Record<string, string> = {}
): string {
  if (target.kind === 'headerField') {
    const info = cv.content.personalInfo;
    switch (target.field) {
      case 'fullName':
        return info.fullName ?? '';
      case 'title':
        return info.title ?? '';
      case 'summary':
        return info.summary ?? '';
      case 'objective':
        return info.objective ?? '';
      case 'contacts':
        return '';
    }
  }

  if (target.kind === 'sectionTitle') {
    return (
      cv.designConfig?.sectionTitles?.[target.sectionKey] ??
      sectionLabels[target.sectionKey] ??
      target.sectionKey
    );
  }

  if (target.kind === 'itemHighlight') {
    switch (target.sectionId) {
      case 'experience': {
        const exp = cv.content.experience.find((e, idx) => matchItemId(e, idx, target.itemId));
        return exp?.highlights?.[target.index] ?? '';
      }
      case 'education': {
        const edu = cv.content.education.find((e, idx) => matchItemId(e, idx, target.itemId));
        return edu?.highlights?.[target.index] ?? '';
      }
      case 'projects': {
        const prj = cv.content.projects.find((p, idx) => matchItemId(p, idx, target.itemId));
        return prj?.highlights?.[target.index] ?? '';
      }
      case 'volunteer': {
        const vol = (cv.content.volunteer ?? []).find((v, idx) =>
          matchItemId(v, idx, target.itemId)
        );
        return vol?.highlights?.[target.index] ?? '';
      }
      default:
        return '';
    }
  }

  switch (target.sectionId) {
    case 'experience': {
      const exp = cv.content.experience.find((e, idx) => matchItemId(e, idx, target.itemId));
      if (!exp) return '';
      if (target.field === 'position') return exp.position;
      if (target.field === 'company') return exp.company;
      if (target.field === 'location') return exp.location ?? '';
      return '';
    }
    case 'education': {
      const edu = cv.content.education.find((e, idx) => matchItemId(e, idx, target.itemId));
      if (!edu) return '';
      if (target.field === 'institution') return edu.institution;
      if (target.field === 'gpa') return edu.gpa ?? '';
      return '';
    }
    case 'skills': {
      const idx = findSkillIndex(cv, target.itemId);
      const sk = idx >= 0 ? cv.content.skills[idx] : undefined;
      if (!sk) return '';
      if (target.field === 'inline') {
        return formatInlineSkillOrInterest(sk.name, sk.keywords) || sk.category || '';
      }
      return sk.name;
    }
    case 'projects': {
      const prj = cv.content.projects.find((p, idx) => matchItemId(p, idx, target.itemId));
      if (!prj) return '';
      if (target.field === 'name') return prj.name;
      if (target.field === 'url') return prj.url ?? '';
      if (target.field === 'description') return prj.description;
      if (target.field === 'technologies') return (prj.technologies ?? []).join(', ');
      return '';
    }
    case 'certifications': {
      const cert = (cv.content.certifications ?? []).find((c, idx) =>
        matchItemId(c, idx, target.itemId)
      );
      if (!cert) return '';
      if (target.field === 'title') return cert.title;
      if (target.field === 'date') return cert.date;
      if (target.field === 'issuer') return cert.issuer;
      if (target.field === 'description') return cert.description ?? '';
      return '';
    }
    case 'awards': {
      const award = (cv.content.awards ?? []).find((a, idx) => matchItemId(a, idx, target.itemId));
      if (!award) return '';
      if (target.field === 'title') return award.title;
      if (target.field === 'date') return award.date;
      if (target.field === 'awarder') return award.awarder;
      if (target.field === 'url') return award.url ?? '';
      if (target.field === 'description') return award.description ?? '';
      return '';
    }
    case 'volunteer': {
      const vol = (cv.content.volunteer ?? []).find((v, idx) => matchItemId(v, idx, target.itemId));
      if (!vol) return '';
      if (target.field === 'position') return vol.position;
      if (target.field === 'organization') return vol.organization;
      if (target.field === 'location') return vol.location ?? '';
      return '';
    }
    case 'interests': {
      const it = (cv.content.interests ?? []).find((i, idx) => matchItemId(i, idx, target.itemId));
      if (!it) return '';
      if (target.field === 'inline') {
        return formatInlineSkillOrInterest(it.name, it.keywords);
      }
      return it.name;
    }
    case 'references': {
      const rf = (cv.content.references ?? []).find((r, idx) => matchItemId(r, idx, target.itemId));
      if (!rf) return '';
      if (target.field === 'name') return rf.name;
      if (target.field === 'description') return rf.description ?? '';
      return '';
    }
    default:
      return '';
  }
}

function updateHighlightAt(
  highlights: string[] | undefined,
  index: number,
  value: string
): string[] {
  const next = [...(highlights ?? [])];
  while (next.length <= index) {
    next.push('');
  }
  next[index] = value;
  return next;
}

/**
 * Purely applies an inline text edit back onto `CvDetail` for two-way data binding.
 */
export function applyInlineFieldValue(
  cv: CvDetail,
  target: PageMapFieldTarget,
  rawValue: string
): CvDetail {
  if (target.kind === 'headerField') {
    if (target.field === 'contacts') return cv;
    return {
      ...cv,
      content: {
        ...cv.content,
        personalInfo: {
          ...cv.content.personalInfo,
          [target.field]: rawValue,
        },
      },
    };
  }

  if (target.kind === 'sectionTitle') {
    const nextTitles = { ...(cv.designConfig?.sectionTitles ?? {}) };
    if (!rawValue.trim()) {
      delete nextTitles[target.sectionKey];
    } else {
      nextTitles[target.sectionKey] = rawValue;
    }
    return {
      ...cv,
      designConfig: {
        ...DEFAULT_DESIGN_BASE,
        ...(cv.designConfig ?? {}),
        sectionTitles: nextTitles,
      },
    };
  }

  if (target.kind === 'itemHighlight') {
    switch (target.sectionId) {
      case 'experience':
        return {
          ...cv,
          content: {
            ...cv.content,
            experience: cv.content.experience.map((e, idx) =>
              matchItemId(e, idx, target.itemId)
                ? { ...e, highlights: updateHighlightAt(e.highlights, target.index, rawValue) }
                : e
            ),
          },
        };
      case 'education':
        return {
          ...cv,
          content: {
            ...cv.content,
            education: cv.content.education.map((e, idx) =>
              matchItemId(e, idx, target.itemId)
                ? { ...e, highlights: updateHighlightAt(e.highlights, target.index, rawValue) }
                : e
            ),
          },
        };
      case 'projects':
        return {
          ...cv,
          content: {
            ...cv.content,
            projects: cv.content.projects.map((p, idx) =>
              matchItemId(p, idx, target.itemId)
                ? { ...p, highlights: updateHighlightAt(p.highlights, target.index, rawValue) }
                : p
            ),
          },
        };
      case 'volunteer':
        return {
          ...cv,
          content: {
            ...cv.content,
            volunteer: (cv.content.volunteer ?? []).map((v, idx) =>
              matchItemId(v, idx, target.itemId)
                ? { ...v, highlights: updateHighlightAt(v.highlights, target.index, rawValue) }
                : v
            ),
          },
        };
      default:
        return cv;
    }
  }

  switch (target.sectionId) {
    case 'experience': {
      if (target.field !== 'position' && target.field !== 'company' && target.field !== 'location') {
        return cv;
      }
      return {
        ...cv,
        content: {
          ...cv.content,
          experience: cv.content.experience.map((e, idx) =>
            matchItemId(e, idx, target.itemId) ? { ...e, [target.field]: rawValue } : e
          ),
        },
      };
    }
    case 'education': {
      if (target.field !== 'institution' && target.field !== 'gpa') return cv;
      return {
        ...cv,
        content: {
          ...cv.content,
          education: cv.content.education.map((e, idx) =>
            matchItemId(e, idx, target.itemId) ? { ...e, [target.field]: rawValue } : e
          ),
        },
      };
    }
    case 'skills': {
      if (target.field !== 'inline') return cv;
      const targetIdx = findSkillIndex(cv, target.itemId);
      if (targetIdx < 0) return cv;
      const parsed = parseInlineSkillOrInterest(rawValue);
      return {
        ...cv,
        content: {
          ...cv.content,
          skills: cv.content.skills.map((s, idx) =>
            idx === targetIdx ? { ...s, name: parsed.name, keywords: parsed.keywords } : s
          ),
        },
      };
    }
    case 'projects': {
      if (
        target.field !== 'name' &&
        target.field !== 'url' &&
        target.field !== 'description' &&
        target.field !== 'technologies'
      ) {
        return cv;
      }
      const nextPatch =
        target.field === 'technologies'
          ? { technologies: parseCommaList(rawValue) }
          : { [target.field]: rawValue };
      return {
        ...cv,
        content: {
          ...cv.content,
          projects: cv.content.projects.map((p, idx) =>
            matchItemId(p, idx, target.itemId) ? { ...p, ...nextPatch } : p
          ),
        },
      };
    }
    case 'certifications': {
      if (
        target.field !== 'title' &&
        target.field !== 'date' &&
        target.field !== 'issuer' &&
        target.field !== 'description'
      ) {
        return cv;
      }
      return {
        ...cv,
        content: {
          ...cv.content,
          certifications: (cv.content.certifications ?? []).map((c, idx) =>
            matchItemId(c, idx, target.itemId) ? { ...c, [target.field]: rawValue } : c
          ),
        },
      };
    }
    case 'awards': {
      if (
        target.field !== 'title' &&
        target.field !== 'date' &&
        target.field !== 'awarder' &&
        target.field !== 'url' &&
        target.field !== 'description'
      ) {
        return cv;
      }
      return {
        ...cv,
        content: {
          ...cv.content,
          awards: (cv.content.awards ?? []).map((a, idx) =>
            matchItemId(a, idx, target.itemId) ? { ...a, [target.field]: rawValue } : a
          ),
        },
      };
    }
    case 'volunteer': {
      if (
        target.field !== 'position' &&
        target.field !== 'organization' &&
        target.field !== 'location'
      ) {
        return cv;
      }
      return {
        ...cv,
        content: {
          ...cv.content,
          volunteer: (cv.content.volunteer ?? []).map((v, idx) =>
            matchItemId(v, idx, target.itemId) ? { ...v, [target.field]: rawValue } : v
          ),
        },
      };
    }
    case 'interests': {
      if (target.field !== 'inline') return cv;
      const parsed = parseInlineSkillOrInterest(rawValue);
      return {
        ...cv,
        content: {
          ...cv.content,
          interests: (cv.content.interests ?? []).map((it, idx) =>
            matchItemId(it, idx, target.itemId)
              ? { ...it, name: parsed.name, keywords: parsed.keywords }
              : it
          ),
        },
      };
    }
    case 'references': {
      if (target.field !== 'name' && target.field !== 'description') return cv;
      return {
        ...cv,
        content: {
          ...cv.content,
          references: (cv.content.references ?? []).map((rf, idx) =>
            matchItemId(rf, idx, target.itemId) ? { ...rf, [target.field]: rawValue } : rf
          ),
        },
      };
    }
    default:
      return cv;
  }
}

/**
 * Maps any PDF field target to its corresponding left-pane `EditorSelection`.
 */
export function fieldTargetToSelection(target: PageMapFieldTarget): EditorSelection | null {
  if (target.kind === 'headerField') {
    return target.field === 'contacts' ? { kind: 'section', sectionId: 'profiles' } : { kind: 'header' };
  }
  if (target.kind === 'sectionTitle') {
    if (target.sectionKey === 'summary') return { kind: 'header' };
    if (LIST_SECTIONS.has(target.sectionKey as ListSectionId)) {
      return { kind: 'section', sectionId: target.sectionKey as ListSectionId };
    }
    return null;
  }
  if (!LIST_SECTIONS.has(target.sectionId as ListSectionId)) {
    return null;
  }
  return {
    kind: 'item',
    sectionId: target.sectionId as ListSectionId,
    itemId: target.itemId,
  };
}
