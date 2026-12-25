'use client';

import type { ReactNode } from 'react';
import {
  Award,
  Briefcase,
  FolderKanban,
  GraduationCap,
  HandHeart,
  Heart,
  Languages,
  Trophy,
  UsersRound,
  Wrench,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import type { ResumeSectionOrderKey } from '@/contracts/cv.contract';
import { resolveEffectiveSectionOrder, resolveSectionHeading } from '@/lib/resume-presets';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';

/** The sections that hold a list of entries and can change places. Profiles belong to the basics. */
export type BodySectionId = Exclude<ResumeSectionOrderKey, 'summary'>;

interface SectionParts {
  icon: ReactNode;
  /** The key of "add an entry" in `workbench.sections`. */
  addKey: string;
  actions: (builder: UseCvBuilderReturn) => {
    add: () => void;
    remove: (id: string) => void;
    toggleHidden: (id: string) => void;
  };
}

const SECTIONS: Record<BodySectionId, SectionParts> = {
  experience: {
    icon: <Briefcase />,
    addKey: 'addRole',
    actions: (b) => ({ add: b.addExperience, remove: b.removeExperience, toggleHidden: b.toggleExperienceVisibility }),
  },
  education: {
    icon: <GraduationCap />,
    addKey: 'addDegree',
    actions: (b) => ({ add: b.addEducation, remove: b.removeEducation, toggleHidden: b.toggleEducationVisibility }),
  },
  skills: {
    icon: <Wrench />,
    addKey: 'addGroup',
    actions: (b) => ({ add: b.addSkill, remove: b.removeSkill, toggleHidden: b.toggleSkillVisibility }),
  },
  projects: {
    icon: <FolderKanban />,
    addKey: 'addProject',
    actions: (b) => ({ add: b.addProject, remove: b.removeProject, toggleHidden: b.toggleProjectVisibility }),
  },
  languages: {
    icon: <Languages />,
    addKey: 'addLanguage',
    actions: (b) => ({ add: b.addLanguage, remove: b.removeLanguage, toggleHidden: b.toggleLanguageVisibility }),
  },
  certifications: {
    icon: <Award />,
    addKey: 'addCertification',
    actions: (b) => ({
      add: b.addCertification,
      remove: b.removeCertification,
      toggleHidden: b.toggleCertificationVisibility,
    }),
  },
  awards: {
    icon: <Trophy />,
    addKey: 'addAward',
    actions: (b) => ({ add: b.addAward, remove: b.removeAward, toggleHidden: b.toggleAwardVisibility }),
  },
  volunteer: {
    icon: <HandHeart />,
    addKey: 'addVolunteer',
    actions: (b) => ({ add: b.addVolunteer, remove: b.removeVolunteer, toggleHidden: b.toggleVolunteerVisibility }),
  },
  interests: {
    icon: <Heart />,
    addKey: 'addInterest',
    actions: (b) => ({ add: b.addInterest, remove: b.removeInterest, toggleHidden: b.toggleInterestVisibility }),
  },
  references: {
    icon: <UsersRound />,
    addKey: 'addReference',
    actions: (b) => ({ add: b.addReference, remove: b.removeReference, toggleHidden: b.toggleReferenceVisibility }),
  },
};

export function entryActions(builder: UseCvBuilderReturn, sectionId: BodySectionId) {
  return SECTIONS[sectionId].actions(builder);
}

export interface SectionMeta {
  id: BodySectionId;
  /** The heading as the CV prints it. */
  label: string;
  /** The heading without the user's own name for it. */
  defaultLabel: string;
  description: string;
  addLabel: string;
  icon: ReactNode;
  count: number;
}

/** The sections in the order of the CV. */
export function useSections({ cv }: UseCvBuilderReturn): SectionMeta[] {
  const locale = useLocale();
  const t = useTranslations('workbench.sections');
  const design = cv.designConfig;

  return resolveEffectiveSectionOrder(design)
    .filter((id): id is BodySectionId => id !== 'summary')
    .map((id) => ({
      id,
      label: resolveSectionHeading(id, design, t(id), locale),
      defaultLabel: resolveSectionHeading(id, design && { ...design, sectionTitles: undefined }, t(id), locale),
      description: t(`${id}Desc`),
      addLabel: t(SECTIONS[id].addKey),
      icon: SECTIONS[id].icon,
      count: (cv.content[id] ?? []).length,
    }));
}
