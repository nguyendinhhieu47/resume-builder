/**
 * @file parse-lists.ts
 * @description Sections without periods: skills, certificates, awards, interests, references.
 */

import type {
  AwardEntry,
  CertificationEntry,
  InterestEntry,
  ReferenceEntry,
  Skill,
} from '../../contracts/cv.contract.ts';
import { isDateLine, readDates } from './date-range.ts';
import { splitRoleAndOrg } from './entry-names.ts';
import { BULLET_PREFIX_RE, EMAIL_SEARCH_RE, plainText, splitColumns, stripMarkdownFormatting, URL_SEARCH_RE } from './text-lines.ts';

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
      // What has no group in the CV has none here.
      name: '',
      category: 'General',
      keywords: [...new Set(uncategorized)],
      hidden: false,
    });
  }

  return skills;
}

const TITLE_SEPARATORS = [' — ', ' – ', ' | ', ' @ '];

/** Title and issuer, only where a sign stands between them that is not part of a name. */
function splitIssuer(text: string): [title: string, issuer: string] {
  const columns = splitColumns(text);
  if (columns.length >= 2) return [columns[0], columns.slice(1).join(' · ')];
  const separator = TITLE_SEPARATORS.find((candidate) => text.indexOf(candidate) > 0);
  if (!separator) return [text, ''];
  const at = text.indexOf(separator);
  return [text.slice(0, at).trim(), text.slice(at + separator.length).trim()];
}

export function parseCertificationsSection(lines: string[]): CertificationEntry[] {
  const entries: CertificationEntry[] = [];
  const texts = lines.map(plainText);
  const dateOf = (text: string) => {
    const dates = readDates(text);
    return dates ? (dates.isRange ? dates.raw : dates.startDate) : '';
  };
  /** A date above its certificate, when the section starts with one. */
  let dateAbove = '';
  const areDatesAbove = isDateLine(texts.find(Boolean) ?? '');

  for (let i = 0; i < texts.length; i++) {
    const text = texts[i];
    if (!text) continue;
    if (isDateLine(text)) {
      const last = entries.at(-1);
      if (!areDatesAbove && last && !last.date) last.date = dateOf(text);
      else if (!areDatesAbove && last) last.description = [last.description, text].filter(Boolean).join(' ');
      else dateAbove = [dateAbove, dateOf(text)].filter(Boolean).join(', ');
      continue;
    }

    const url = text.match(URL_SEARCH_RE)?.[0];
    const withoutUrl = url ? text.replace(url, '').trim() : text;
    let date = dateOf(withoutUrl);
    const body = date ? (readDates(withoutUrl)?.withoutDate ?? withoutUrl) : withoutUrl;
    if (!date && !areDatesAbove && isDateLine(texts[i + 1] ?? '')) date = dateOf(texts[++i]);
    if (!date) [date, dateAbove] = [dateAbove, ''];

    // The line below, when it has no date, says who gave it and perhaps for what.
    const below = texts[i + 1] ?? '';
    const hasIssuerBelow = Boolean(below) && !readDates(below) && !/^###\s+/.test(lines[i + 1] ?? '');
    const [issuerBelow, ...about] = hasIssuerBelow ? splitColumns(below) : [];
    if (hasIssuerBelow) i++;
    const [title, issuer] = hasIssuerBelow ? [body, issuerBelow] : splitIssuer(body);

    entries.push({
      id: crypto.randomUUID(),
      title: title || text,
      issuer,
      date,
      ...(url ? { url } : {}),
      ...(about.length > 0 ? { description: about.join(' ') } : {}),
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

/** `name`: the word for them in the language of the CV. The pages put it before the list. */
export function parseInterestsSection(lines: string[], name: string): InterestEntry[] {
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
      name,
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
      position: secondary,
      company: '',
      ...(emailMatch ? { email: emailMatch[0] } : {}),
      hidden: false,
    });
  }
  return entries;
}
