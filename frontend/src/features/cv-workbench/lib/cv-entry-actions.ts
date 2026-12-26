/**
 * @file cv-entry-actions.ts
 * @description What the forms do with the entries of a CV: add, change, remove and hide them.
 */

import type {
  AwardEntry,
  CertificationEntry,
  CvContent,
  CvDetail,
  EducationEntry,
  ExperienceEntry,
  InterestEntry,
  LanguageEntry,
  ProfileEntry,
  ProjectEntry,
  ReferenceEntry,
  Skill,
  VolunteerEntry,
} from '@/contracts/cv.contract';
import {
  appendSectionItem,
  patchSectionItemById,
  prependSectionItem,
  removeSectionItemById,
  toggleSectionItemHiddenById,
  type ArraySectionKey,
  type SectionElement,
} from './cv-collection-mutators.ts';
import { newEntry } from './new-entry.ts';
import { patchSkillGroup } from './skill-group.ts';

export interface CvEntryActions {
  addProfile: (network?: string) => void;
  updateProfile: (id: string, updates: Partial<ProfileEntry>) => void;
  removeProfile: (id: string) => void;
  toggleProfileVisibility: (id: string) => void;

  addExperience: () => void;
  updateExperience: (id: string, updates: Partial<ExperienceEntry>) => void;
  removeExperience: (id: string) => void;
  toggleExperienceVisibility: (id: string) => void;

  addEducation: () => void;
  updateEducation: (id: string, updates: Partial<EducationEntry>) => void;
  removeEducation: (id: string) => void;
  toggleEducationVisibility: (id: string) => void;

  addProject: () => void;
  updateProject: (id: string, updates: Partial<ProjectEntry>) => void;
  removeProject: (id: string) => void;
  toggleProjectVisibility: (id: string) => void;

  addSkill: () => void;
  /** `entryId` as in `skillEntryId`: it finds a group that has no id, too. */
  patchSkill: (entryId: string, change: (group: Skill) => Partial<Skill>) => void;
  removeSkill: (nameOrId: string) => void;
  toggleSkillVisibility: (nameOrId: string) => void;

  addLanguage: () => void;
  updateLanguage: (id: string, updates: Partial<LanguageEntry>) => void;
  removeLanguage: (id: string) => void;
  toggleLanguageVisibility: (id: string) => void;

  addCertification: () => void;
  updateCertification: (id: string, updates: Partial<CertificationEntry>) => void;
  removeCertification: (id: string) => void;
  toggleCertificationVisibility: (id: string) => void;

  addAward: () => void;
  updateAward: (id: string, updates: Partial<AwardEntry>) => void;
  removeAward: (id: string) => void;
  toggleAwardVisibility: (id: string) => void;

  addInterest: () => void;
  updateInterest: (id: string, updates: Partial<InterestEntry>) => void;
  removeInterest: (id: string) => void;
  toggleInterestVisibility: (id: string) => void;

  addVolunteer: () => void;
  updateVolunteer: (id: string, updates: Partial<VolunteerEntry>) => void;
  removeVolunteer: (id: string) => void;
  toggleVolunteerVisibility: (id: string) => void;

  addReference: () => void;
  updateReference: (id: string, updates: Partial<ReferenceEntry>) => void;
  removeReference: (id: string) => void;
  toggleReferenceVisibility: (id: string) => void;
}

type SetCv = (updater: (prev: CvDetail) => CvDetail) => void;

function entriesOf<K extends ArraySectionKey>(setCv: SetCv, section: K) {
  return {
    prepend: (entry: SectionElement<K>) => setCv((prev) => prependSectionItem(prev, section, entry)),
    append: (entry: SectionElement<K>) => setCv((prev) => appendSectionItem(prev, section, entry)),
    update: (id: string, updates: Partial<SectionElement<K>>) =>
      setCv((prev) => patchSectionItemById(prev, section, id, updates)),
    remove: (id: string) => setCv((prev) => removeSectionItemById(prev, section, id)),
    toggle: (id: string) => setCv((prev) => toggleSectionItemHiddenById(prev, section, id)),
  };
}

/** Old skill groups have no id: their name or their place stands for it. */
const isSkill = (nameOrId: string) => (group: Skill, index: number) =>
  group.id === nameOrId || group.name === nameOrId || `skill-${index}` === nameOrId;

const withSkills = (prev: CvDetail, skills: CvContent['skills']): CvDetail => ({
  ...prev,
  content: { ...prev.content, skills },
});

export function cvEntryActions(setCv: SetCv): CvEntryActions {
  const experience = entriesOf(setCv, 'experience');
  const education = entriesOf(setCv, 'education');
  const projects = entriesOf(setCv, 'projects');
  const languages = entriesOf(setCv, 'languages');
  const certifications = entriesOf(setCv, 'certifications');
  const profiles = entriesOf(setCv, 'profiles');
  const awards = entriesOf(setCv, 'awards');
  const interests = entriesOf(setCv, 'interests');
  const volunteer = entriesOf(setCv, 'volunteer');
  const references = entriesOf(setCv, 'references');

  return {
    addExperience: () => experience.prepend(newEntry.experience()),
    updateExperience: experience.update,
    removeExperience: experience.remove,
    toggleExperienceVisibility: experience.toggle,

    addEducation: () => education.prepend(newEntry.education()),
    updateEducation: education.update,
    removeEducation: education.remove,
    toggleEducationVisibility: education.toggle,

    addProject: () => projects.prepend(newEntry.projects()),
    updateProject: projects.update,
    removeProject: projects.remove,
    toggleProjectVisibility: projects.toggle,

    addLanguage: () => languages.append(newEntry.languages()),
    updateLanguage: languages.update,
    removeLanguage: languages.remove,
    toggleLanguageVisibility: languages.toggle,

    addCertification: () => certifications.append(newEntry.certifications()),
    updateCertification: certifications.update,
    removeCertification: certifications.remove,
    toggleCertificationVisibility: certifications.toggle,

    addProfile: (network = 'LinkedIn') => 
      profiles.append({ id: crypto.randomUUID(), network, username: '', url: '', hidden: false }),
    updateProfile: profiles.update,
    removeProfile: profiles.remove,
    toggleProfileVisibility: profiles.toggle,

    addAward: () => awards.append(newEntry.awards()),
    updateAward: awards.update,
    removeAward: awards.remove,
    toggleAwardVisibility: awards.toggle,

    addInterest: () => interests.append(newEntry.interests()),
    updateInterest: interests.update,
    removeInterest: interests.remove,
    toggleInterestVisibility: interests.toggle,

    addVolunteer: () => volunteer.append(newEntry.volunteer()),
    updateVolunteer: volunteer.update,
    removeVolunteer: volunteer.remove,
    toggleVolunteerVisibility: volunteer.toggle,

    addReference: () => references.append(newEntry.references()),
    updateReference: references.update,
    removeReference: references.remove,
    toggleReferenceVisibility: references.toggle,

    addSkill: () => setCv((prev) => appendSectionItem(prev, 'skills', newEntry.skills())),
    patchSkill: (entryId, change) => setCv((prev) => patchSkillGroup(prev, entryId, change)),
    removeSkill: (nameOrId) =>
      setCv((prev) => {
        const isIt = isSkill(nameOrId);
        return withSkills(prev, prev.content.skills.filter((group, index) => !isIt(group, index)));
      }),
    toggleSkillVisibility: (nameOrId) =>
      setCv((prev) => {
        const isIt = isSkill(nameOrId);
        return withSkills(
          prev,
          prev.content.skills.map((group, index) => (isIt(group, index) ? { ...group, hidden: !group.hidden } : group)),
        );
      }),
  };
}
