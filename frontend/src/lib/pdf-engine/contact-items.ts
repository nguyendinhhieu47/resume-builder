import type { CvContent, ProfileEntry } from '@/contracts/cv.contract';
import { mailHref, profileHref, telHref, webHref } from '../link-targets.ts';
import { hasWideText, type LineRoom } from './contact-layout.ts';
import type { ResumePdfLabels } from './pdf-theme.ts';

export type ContactKind =
  | 'phone'
  | 'email'
  | 'dob'
  | 'gender'
  | 'location'
  | 'website'
  | 'linkedin'
  | 'github'
  | 'profile';

export interface ContactItem {
  kind: ContactKind;
  value: string;
  /** Localised field label, used by labelled-block contact layouts ("Điện thoại"). */
  label: string;
  /** Where it goes when it is pressed. */
  href?: string;
}

export function normalizeUrlKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}

function kindForNetwork(network: string | undefined): ContactKind {
  const n = (network || '').trim().toLowerCase();
  if (n === 'linkedin') return 'linkedin';
  if (n === 'github') return 'github';
  return 'profile';
}

function genderValue(gender: string | undefined, labels: ResumePdfLabels): string {
  if (gender === 'male') return labels.genderMale ?? 'Male';
  if (gender === 'female') return labels.genderFemale ?? 'Female';
  if (gender === 'other') return labels.genderOther ?? 'Other';
  return '';
}

/** The links the header prints after the other contacts: none that is hidden or still empty, and no address twice. */
export function printedLinks(content: CvContent): {
  legacy: { kind: 'linkedin' | 'github'; value: string }[];
  profiles: ProfileEntry[];
} {
  const { phone, email, location, website, linkedin, github } = content.personalInfo;
  const seen = new Set(
    [phone, email, location, website].flatMap((raw) => {
      const value = raw?.trim();
      return value && (value.includes('.') || value.startsWith('http')) ? [normalizeUrlKey(value)] : [];
    })
  );
  const isNew = (address: string) => {
    const key = normalizeUrlKey(address);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  const legacy = (
    [
      ['linkedin', linkedin],
      ['github', github],
    ] as const
  ).flatMap(([kind, raw]) => {
    const value = raw?.trim();
    return value && isNew(value) ? [{ kind, value }] : [];
  });
  const profiles = (content.profiles || [])
    .map((profile) => ({ ...profile, username: profile.username?.trim(), url: profile.url?.trim() ?? '' }))
    // A link that was just added has only the network it starts with.
    .filter(({ hidden, username, url }) => !hidden && (url ? isNew(url) : Boolean(username)));
  return { legacy, profiles };
}

/**
 * Typed header contacts.
 * - `photo`: phone, email, date of birth, gender, address, website, profiles.
 * - `legacy`: the order existing templates have always used (email, phone, location, website,
 *   legacy links, profiles), then date of birth and gender.
 */
export function buildContactItems(
  content: CvContent,
  labels: ResumePdfLabels,
  order: 'photo' | 'legacy' = 'legacy'
): ContactItem[] {
  const pi = content.personalInfo;
  const basic = (kind: ContactKind, raw: string | undefined, label: string, href?: string): ContactItem | null => {
    const value = raw?.trim();
    return value ? { kind, value, label, href } : null;
  };

  const phone = () => basic('phone', pi.phone, labels.phoneLabel ?? 'Phone', telHref(pi.phone));
  const email = () => basic('email', pi.email, labels.emailLabel ?? 'Email', mailHref(pi.email));
  const location = () => basic('location', pi.location, labels.addressLabel ?? 'Address');
  const website = () => basic('website', pi.website, labels.websiteLabel ?? 'Website', webHref(pi.website));
  const dob = (): ContactItem | null => {
    const value = pi.dateOfBirth?.trim();
    return value ? { kind: 'dob', value, label: labels.dobLabel ?? 'Date of birth' } : null;
  };
  const gender = (): ContactItem | null => {
    const value = genderValue(pi.gender, labels);
    return value ? { kind: 'gender', value, label: labels.genderLabel ?? 'Gender' } : null;
  };

  const links = (): ContactItem[] => {
    const { legacy, profiles } = printedLinks(content);
    const out: ContactItem[] = legacy.map(({ kind, value }) => ({
      kind,
      value,
      label: kind === 'linkedin' ? 'LinkedIn' : 'GitHub',
      href: profileHref({ network: kind, username: value }),
    }));
    for (const p of profiles) {
      const formatted =
        p.username && p.network ? `${p.network}: @${p.username.replace(/^@/, '')}` : p.url || p.network;
      if (formatted?.trim()) {
        out.push({
          kind: kindForNetwork(p.network),
          value: formatted.trim(),
          label: p.network || 'Profile',
          href: profileHref(p),
        });
      }
    }
    return out;
  };

  const ordered =
    order === 'photo'
      ? [phone(), email(), dob(), gender(), location(), website(), ...links()]
      : [email(), phone(), location(), website(), ...links(), dob(), gender()];
  return ordered.filter((item): item is ContactItem => item !== null);
}

const LONG_TOKEN = 24;
const MAX_CHUNK = 20;
const BREAK_AFTER = new Set(['/', '-', '.', '_', '?', '&', '=', '#', '+']);

/**
 * Splits a contact value with a long unbroken word (typically a URL) into pieces that end
 * after URL punctuation, at most 20 characters each. The PDF draws the pieces as a wrapping
 * row, so the column can break the line without inserting any character into the text;
 * the layout engine would otherwise widen the column to fit the whole word. With `room`, a word
 * or piece wider than the line counts as too long as well.
 *
 * Chinese, Japanese and Korean stay whole: with them the columns have a fixed width, and in a
 * fixed column the engine breaks lines itself, never before a closing or after an opening mark.
 */
export function splitBreakableChunks(value: string, room?: LineRoom): string[] {
  const isTooWide = (text: string) => room !== undefined && room.widthOf(text) > room.maxWidthPt;
  if (hasWideText(value)) return [value];
  if (!value.split(/\s+/).some((token) => token.length > LONG_TOKEN || isTooWide(token))) return [value];
  const chunks: string[] = [];
  let current = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    current += ch;
    const next = value[i + 1];
    const endsAtBreak = BREAK_AFTER.has(ch) && next !== undefined && !BREAK_AFTER.has(next);
    if (endsAtBreak || current.length >= MAX_CHUNK || (next !== undefined && isTooWide(current + next))) {
      chunks.push(current);
      current = '';
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * The lines of a small text in a side column; the pieces of one line may wrap between them.
 * A very long word gets a line of its own, the words around it stay together. Korean is broken at
 * its spaces: the engine would break it inside a word.
 */
export function splitDetailLines(value: string, room: LineRoom): string[][] {
  if (hasWideText(value) && !/[\uAC00-\uD7AF]/.test(value)) return [[value]];
  const isKorean = hasWideText(value);
  const lines: string[][] = [];
  let words = '';
  const endLine = () => {
    if (words) lines.push([words]);
    words = '';
  };
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const pieces = splitBreakableChunks(word, room);
    if (pieces.length > 1) {
      endLine();
      lines.push(pieces);
      continue;
    }
    if (isKorean && words && room.widthOf(`${words} ${word}`) > room.maxWidthPt) endLine();
    words = words ? `${words} ${word}` : word;
  }
  endLine();
  return lines;
}
