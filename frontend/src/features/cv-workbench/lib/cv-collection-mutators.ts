import type { CvContent, CvDetail } from '@/contracts/cv.contract';

export type ArraySectionKey = {
  [K in keyof CvContent]-?: NonNullable<CvContent[K]> extends unknown[] ? K : never;
}[keyof CvContent];

export type SectionElement<K extends ArraySectionKey> = NonNullable<CvContent[K]>[number];

export function prependSectionItem<K extends ArraySectionKey>(
  prev: CvDetail,
  key: K,
  item: SectionElement<K>
): CvDetail {
  const current = (prev.content[key] as SectionElement<K>[] | undefined) ?? [];
  return {
    ...prev,
    content: {
      ...prev.content,
      [key]: [item, ...current],
    },
  };
}

export function appendSectionItem<K extends ArraySectionKey>(
  prev: CvDetail,
  key: K,
  item: SectionElement<K>
): CvDetail {
  const current = (prev.content[key] as SectionElement<K>[] | undefined) ?? [];
  return {
    ...prev,
    content: {
      ...prev.content,
      [key]: [...current, item],
    },
  };
}

export function patchSectionItemById<K extends ArraySectionKey>(
  prev: CvDetail,
  key: K,
  id: string,
  updates: Partial<SectionElement<K>>
): CvDetail {
  const current = (prev.content[key] as (SectionElement<K> & { id?: string })[] | undefined) ?? [];
  return {
    ...prev,
    content: {
      ...prev.content,
      [key]: current.map((entry) => (entry.id === id ? { ...entry, ...updates } : entry)),
    },
  };
}

export function removeSectionItemById<K extends ArraySectionKey>(
  prev: CvDetail,
  key: K,
  id: string
): CvDetail {
  const current = (prev.content[key] as (SectionElement<K> & { id?: string })[] | undefined) ?? [];
  return {
    ...prev,
    content: {
      ...prev.content,
      [key]: current.filter((entry) => entry.id !== id),
    },
  };
}

export function toggleSectionItemHiddenById<K extends ArraySectionKey>(
  prev: CvDetail,
  key: K,
  id: string
): CvDetail {
  const current =
    (prev.content[key] as (SectionElement<K> & { id?: string; hidden?: boolean })[] | undefined) ??
    [];
  return {
    ...prev,
    content: {
      ...prev.content,
      [key]: current.map((entry) =>
        entry.id === id ? { ...entry, hidden: !entry.hidden } : entry
      ),
    },
  };
}

type PersonalInfo = CvContent['personalInfo'];

/**
 * Sets one personal-info field. `gender` only accepts the schema's values; the empty option
 * (or anything else) removes it so the saved CV still validates.
 */
export function setPersonalInfoField(info: PersonalInfo, field: string, value: string): PersonalInfo {
  if (field === 'gender') {
    const { gender: _previous, ...rest } = info;
    void _previous;
    return value === 'male' || value === 'female' || value === 'other' ? { ...rest, gender: value } : rest;
  }
  return { ...info, [field]: value };
}
