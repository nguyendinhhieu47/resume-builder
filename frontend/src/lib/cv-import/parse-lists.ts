/**
 * @file parse-lists.ts
 * @description Sections without periods: skills, projects, languages, certificates, awards, interests, references.
 */

import type {
  AwardEntry,
  CertificationEntry,
  InterestEntry,
  LanguageEntry,
  ProjectEntry,
  ReferenceEntry,
  Skill,
} from '../../contracts/cv.contract.ts';
import { collectBulletLines, splitRoleAndOrg } from './entry-lines.ts';
import { mapFluency } from './normalize-cv.ts';
import { OWN_LABELS } from './section-headings.ts';
import { BULLET_PREFIX_RE, EMAIL_SEARCH_RE, splitColumns, stripMarkdownFormatting, URL_SEARCH_RE } from './text-lines.ts';

const OWN_TECH_LABELS = [...new Set(OWN_LABELS.map(({ technologies }) => technologies.replace(/[:：]$/, '')))]
  .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|');
const TECH_LABEL_RE = new RegExp(
  `^(?:${OWN_TECH_LABELS}|Tech Stack|Technologies|Tech|Stack|Tools|Công nghệ|Công cụ[^:：]*)\\s*[:：]\\s*(.+)$`,
  'i'
);

export function parseSkillsSection(lines: string[]): Skill[] {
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

export function parseProjectsSection(lines: string[]): ProjectEntry[] {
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

export function parseLanguagesSection(lines: string[]): LanguageEntry[] {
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

export function parseCertificationsSection(lines: string[]): CertificationEntry[] {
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

export function parseAwardsSection(lines: string[]): AwardEntry[] {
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

export function parseInterestsSection(lines: string[]): InterestEntry[] {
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

export function parseReferencesSection(lines: string[]): ReferenceEntry[] {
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
