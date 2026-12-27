/**
 * @file complete-content.ts
 * @description Makes a stored content safe to show and edit. The server stores what it is sent, so
 * parts can be missing (written by an agent or an old version) or be of another kind. What a person
 * typed is never judged here: an unfinished email is theirs to finish.
 */

import type { CoverLetterContent } from '../../contracts/cover-letter.contract.ts';
import type { CvContent, DesignConfig } from '../../contracts/cv.contract.ts';

type Fields = Record<string, unknown>;

/** What the code relies on in each entry; other fields are left as they are. */
interface EntryShape {
  /** Always there, as a text. The first one is what an entry that is only a text says. */
  texts: readonly string[];
  /** Texts that may be missing. */
  optional?: readonly string[];
  lists?: readonly string[];
  hasEndDate?: boolean;
  /** Works without an id. */
  isIdOptional?: boolean;
}

const ENTRIES = {
  experience: { texts: ['position', 'company', 'startDate'], optional: ['location'], lists: ['highlights'], hasEndDate: true },
  education: { texts: ['institution', 'degree', 'field', 'startDate'], optional: ['gpa'], lists: ['highlights'], hasEndDate: true },
  skills: { texts: ['name'], optional: ['category'], lists: ['keywords'], isIdOptional: true },
  projects: { texts: ['name', 'description'], optional: ['url', 'sourceUrl'], lists: ['technologies', 'highlights'] },
  profiles: { texts: ['network', 'url'], optional: ['username', 'icon'] },
  certifications: { texts: ['title', 'issuer', 'date'], optional: ['url', 'description'] },
  awards: { texts: ['title', 'awarder', 'date'], optional: ['url', 'description'] },
  interests: { texts: ['name'], lists: ['keywords'] },
  volunteer: { texts: ['position', 'organization', 'startDate'], optional: ['location', 'url'], lists: ['highlights'], hasEndDate: true },
  references: { texts: ['name', 'position', 'company'], optional: ['email', 'phone', 'description'] },
  languages: { texts: ['language'], optional: ['fluency', 'certification'] },
} satisfies Record<string, EntryShape>;

const PERSON_TEXTS = ['fullName', 'title', 'email'];
const PERSON_OPTIONAL = [
  'phone', 'location', 'website', 'linkedin', 'github', 'summary', 'objective', 'avatar', 'dateOfBirth', 'gender',
];
const SENDER_TEXTS = ['fullName', 'title', 'email', 'phone', 'location', 'website'];
const RECIPIENT_TEXTS = ['name', 'title', 'company', 'address'];
const LETTER_TEXTS = ['date', 'subject', 'greeting', 'signOff'];

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

/** One value in the place of a list is a list of one. */
const listOf = (value: unknown): unknown[] =>
  (Array.isArray(value) ? value : [value]).filter((item) => item !== null && item !== undefined);

function withTexts(value: unknown, texts: readonly string[], optional: readonly string[] = []): Fields {
  const fields: Fields = isFields(value) ? { ...value } : {};
  for (const key of texts) fields[key] = textOf(fields[key]);
  for (const key of optional) {
    if (fields[key] === null || fields[key] === undefined) delete fields[key];
    else fields[key] = textOf(fields[key]);
  }
  return fields;
}

function completeEntry(value: unknown, shape: EntryShape): Fields {
  const entry = withTexts(isFields(value) ? value : { [shape.texts[0]]: value }, shape.texts, shape.optional);
  for (const key of shape.lists ?? []) entry[key] = listOf(entry[key]).map(textOf);
  if (shape.hasEndDate) entry.endDate = entry.endDate === null || entry.endDate === undefined ? null : textOf(entry.endDate);
  return entry;
}

/** The same content always gets the same ids: opening it again must not look like a change. */
function withIds(entries: Fields[], section: number, isOptional = false): Fields[] {
  const stored = new Set(entries.map(({ id }) => id));
  const used = new Set<unknown>();
  let next = 0;
  const newId = () => {
    let id: string;
    do id = `00000000-0000-4000-8000-${((section + 1) * 0x10000 + next++).toString(16).padStart(12, '0')}`;
    while (stored.has(id));
    return id;
  };
  return entries.map((entry) => {
    if (isOptional && (entry.id === undefined || entry.id === null)) return entry;
    const hasOwn = typeof entry.id === 'string' && entry.id !== '' && !used.has(entry.id);
    const id = hasOwn ? entry.id : newId();
    used.add(id);
    return hasOwn ? entry : { ...entry, id };
  });
}

export function completeCvContent(value: unknown): CvContent {
  const content: Fields = isFields(value) ? { ...value } : {};
  content.personalInfo = withTexts(content.personalInfo, PERSON_TEXTS, PERSON_OPTIONAL);
  Object.entries<EntryShape>(ENTRIES).forEach(([key, shape], section) => {
    // The one list the contract leaves out when there is none.
    if (key === 'languages' && (content[key] === undefined || content[key] === null)) return void delete content[key];
    const entries = listOf(content[key]).map((entry) => completeEntry(entry, shape));
    content[key] = withIds(entries, section, shape.isIdOptional);
  });
  return content as unknown as CvContent;
}

const DESIGN_NUMBERS = ['fontSize', 'lineHeight', 'marginMm'] as const;
const DESIGN_TEXTS = [
  'paperSize', 'documentLanguage', 'primaryColor', 'sidebarPosition', 'skillStyle', 'avatarShape', 'industry', 'customCss',
] as const;

/** The page cannot be drawn in another one. */
const FONTS: readonly unknown[] = ['serif', 'sans', 'mono'];

/** Values outside the range of a control stay; one of another kind goes, and the template's counts. */
export function completeDesign(value: unknown): DesignConfig | undefined {
  if (!isFields(value)) return undefined;
  const design: Fields = { ...value };
  const drop = (key: string, isRight: boolean) => {
    if (key in design && !isRight) delete design[key];
  };
  for (const key of DESIGN_NUMBERS) {
    if (typeof design[key] === 'string' && design[key].trim()) design[key] = Number(design[key]);
    drop(key, Number.isFinite(design[key]));
  }
  for (const key of DESIGN_TEXTS) drop(key, typeof design[key] === 'string');
  drop('fontFamily', FONTS.includes(design.fontFamily));
  drop('sectionOrder', Array.isArray(design.sectionOrder));
  drop('sectionTitles', isFields(design.sectionTitles) && Object.values(design.sectionTitles).every((title) => typeof title === 'string'));
  return design as unknown as DesignConfig;
}

export function completeLetterContent(value: unknown): CoverLetterContent {
  const content = withTexts(value, LETTER_TEXTS);
  return {
    ...content,
    sender: withTexts(content.sender, SENDER_TEXTS),
    recipient: withTexts(content.recipient, RECIPIENT_TEXTS),
    paragraphs: listOf(content.paragraphs).map(textOf),
  } as unknown as CoverLetterContent;
}
