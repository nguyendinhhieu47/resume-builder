import type { CvDetail, Skill } from '@/contracts/cv.contract';

import { skillEntryId } from './editor-selection.ts';

/** The group an entry card stands for; a group without an id is known by its place. */
export function findSkillGroup(cv: CvDetail, entryId: string): Skill | undefined {
  return cv.content.skills.find((group, index) => skillEntryId(group, index) === entryId);
}

/**
 * Changes that one group. Not by its name: two groups without an id can share a name, if only for
 * the moment in which somebody types it, and both would then take the edit.
 */
export function patchSkillGroup(
  cv: CvDetail,
  entryId: string,
  change: (group: Skill) => Partial<Skill>,
): CvDetail {
  const target = findSkillGroup(cv, entryId);
  if (!target) return cv;
  const skills = cv.content.skills.map((group) => (group === target ? { ...group, ...change(group) } : group));
  return { ...cv, content: { ...cv.content, skills } };
}
