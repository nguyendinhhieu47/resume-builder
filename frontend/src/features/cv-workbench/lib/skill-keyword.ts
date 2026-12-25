/**
 * @file skill-keyword.ts
 * @description Adding one keyword of a job description to the CV's skills, and taking it back.
 */

import type { CvDetail, Skill } from '@/contracts/cv.contract';

import { hasContent } from '../../../lib/cv-entries.ts';

export interface AddedKeyword {
  keyword: string;
  groupId?: string;
  groupName: string;
  groupIndex: number;
  /** The CV showed no skill group, so one was made for the keyword. */
  isNewGroup: boolean;
}

/** Old and imported data may have no list of skills. */
const skillsOf = (cv: CvDetail): Skill[] => cv.content.skills ?? [];

/** Where a keyword goes: the first group the CV shows. */
export function keywordGroup(cv: CvDetail): Skill | undefined {
  return skillsOf(cv).find((group) => !group.hidden && hasContent(group));
}

const withSkills = (cv: CvDetail, skills: Skill[]): CvDetail => ({ ...cv, content: { ...cv.content, skills } });

/** `null` when a group the CV shows has the keyword already. */
export function addKeyword(
  cv: CvDetail,
  keyword: string,
  newGroup: { id: string; name: string },
): { cv: CvDetail; added: AddedKeyword } | null {
  const skills = skillsOf(cv);
  const isSame = (other: string) => other.trim().toLowerCase() === keyword.toLowerCase();
  if (skills.some((group) => !group.hidden && group.keywords?.some(isSame))) return null;

  const group = keywordGroup(cv);
  if (!group) {
    const made: Skill = { ...newGroup, category: 'General', keywords: [keyword], hidden: false };
    return {
      cv: withSkills(cv, [...skills, made]),
      added: { keyword, groupId: made.id, groupName: made.name, groupIndex: skills.length, isNewGroup: true },
    };
  }
  const groupIndex = skills.indexOf(group);
  return {
    cv: withSkills(
      cv,
      skills.map((other) => (other === group ? { ...group, keywords: [...(group.keywords ?? []), keyword] } : other)),
    ),
    added: { keyword, groupId: group.id, groupName: group.name, groupIndex, isNewGroup: false },
  };
}

/** The group the keyword is in now. One without an id is found by its place, else by its name. */
function groupWith(cv: CvDetail, added: AddedKeyword): Skill | undefined {
  const skills = skillsOf(cv);
  const hasIt = (group: Skill | undefined) => Boolean(group?.keywords?.includes(added.keyword));
  if (added.groupId) return skills.find((group) => group.id === added.groupId && hasIt(group));
  const inPlace = skills[added.groupIndex];
  return hasIt(inPlace) ? inPlace : skills.find((group) => group.name === added.groupName && hasIt(group));
}

export function hasAddedKeyword(cv: CvDetail, added: AddedKeyword): boolean {
  return groupWith(cv, added) !== undefined;
}

/** Takes the keyword out again and leaves every other edit alone. */
export function removeAddedKeyword(cv: CvDetail, added: AddedKeyword): CvDetail {
  const group = groupWith(cv, added);
  if (!group) return cv;
  const skills = skillsOf(cv);
  const isUntouched = added.isNewGroup && group.keywords.length === 1 && group.name === added.groupName;
  if (isUntouched) return withSkills(cv, skills.filter((other) => other !== group));
  const at = group.keywords.lastIndexOf(added.keyword);
  const keywords = group.keywords.filter((_, index) => index !== at);
  return withSkills(cv, skills.map((other) => (other === group ? { ...group, keywords } : other)));
}
