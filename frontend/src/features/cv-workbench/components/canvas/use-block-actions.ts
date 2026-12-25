'use client';

import { useCallback, useMemo } from 'react';

import type { CvDetail, ResumeSectionOrderKey } from '@/contracts/cv.contract';
import type { PageMap, PageMapNode } from '@/lib/pdf-engine/page-map';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { entryForAi } from '../../lib/ai-content';
import { skillEntryId, type ListSectionId } from '../../lib/editor-selection';
import { sameColumnSections } from './canvas-sections';

type Direction = 'up' | 'down';

interface BlockActionsOptions {
  builder: Partial<UseCvBuilderReturn>;
  cv: CvDetail;
  pageMap: PageMap | null;
  sectionLabels: Record<string, string>;
  /** Closes the open field or details; the block may be about to leave the page. */
  close: () => void;
}

/** What the action bar on a selected block does to the CV. */
export function useBlockActions({ builder, cv, pageMap, sectionLabels, close }: BlockActionsOptions) {
  const toggleHide = useCallback(
    (sectionId: ListSectionId, itemId: string) => {
      const toggles: Record<ListSectionId, ((id: string) => void) | undefined> = {
        profiles: builder.toggleProfileVisibility,
        experience: builder.toggleExperienceVisibility,
        education: builder.toggleEducationVisibility,
        skills: builder.toggleSkillVisibility,
        projects: builder.toggleProjectVisibility,
        languages: builder.toggleLanguageVisibility,
        awards: builder.toggleAwardVisibility,
        certifications: builder.toggleCertificationVisibility,
        interests: builder.toggleInterestVisibility,
        volunteer: builder.toggleVolunteerVisibility,
        references: builder.toggleReferenceVisibility,
      };
      close();
      toggles[sectionId]?.(itemId);
    },
    [builder, close]
  );

  const deleteItem = useCallback(
    (sectionId: ListSectionId, itemId: string) => {
      const removers: Record<ListSectionId, ((id: string) => void) | undefined> = {
        profiles: builder.removeProfile,
        experience: builder.removeExperience,
        education: builder.removeEducation,
        skills: builder.removeSkill,
        projects: builder.removeProject,
        languages: builder.removeLanguage,
        awards: builder.removeAward,
        certifications: builder.removeCertification,
        interests: builder.removeInterest,
        volunteer: builder.removeVolunteer,
        references: builder.removeReference,
      };
      close();
      removers[sectionId]?.(itemId);
      builder.setSelection?.({ kind: 'section', sectionId });
    },
    [builder, close]
  );

  const addItem = useCallback(
    (sectionId: ListSectionId) => {
      const adders: Record<ListSectionId, (() => void) | undefined> = {
        profiles: () => builder.addProfile?.(),
        experience: builder.addExperience,
        education: builder.addEducation,
        skills: builder.addSkill,
        projects: builder.addProject,
        languages: builder.addLanguage,
        awards: builder.addAward,
        certifications: builder.addCertification,
        interests: builder.addInterest,
        volunteer: builder.addVolunteer,
        references: builder.addReference,
      };
      adders[sectionId]?.();
    },
    [builder]
  );

  const moveSection = useCallback(
    (sectionKey: ResumeSectionOrderKey, direction: Direction) => {
      const column = sameColumnSections(cv, pageMap, sectionKey);
      builder.moveSectionOrder?.(sectionKey, direction, column.length > 0 ? column : undefined);
    },
    [builder, cv, pageMap]
  );

  const moveItem = useCallback(
    (sectionId: ListSectionId, itemId: string, direction: Direction) => {
      builder.moveSectionItem?.(sectionId, itemId, direction, { visibleOnly: true });
    },
    [builder]
  );

  const askAi = useCallback(
    (node: PageMapNode) => {
      if (!builder.askAiWithContext) return;
      if (node.kind === 'header') {
        const { summary, title } = cv.content.personalInfo;
        builder.askAiWithContext({ section: 'personalInfo', label: sectionLabels.basics, text: summary || title || '' });
        return;
      }
      const { sectionId } = node;
      const label = sectionLabels[sectionId] || sectionId;
      const content: unknown = cv.content[sectionId as keyof CvDetail['content']];
      const entries = Array.isArray(content) ? (content as Array<{ id?: string }>) : [];
      if (node.kind === 'item') {
        const entry = entries.find(
          (item, index) =>
            (sectionId === 'skills' ? skillEntryId(item, index) : item.id || String(index)) === node.itemId
        );
        builder.askAiWithContext({
          section: sectionId,
          itemId: node.itemId,
          label,
          text: entry ? JSON.stringify(entryForAi(entry)) : '',
        });
        return;
      }
      builder.askAiWithContext({
        section: sectionId,
        label,
        text: Array.isArray(content) ? JSON.stringify(entries.slice(0, 5).map(entryForAi)) : '',
      });
    },
    [builder, cv, sectionLabels]
  );

  const canAskAi = Boolean(builder.askAiWithContext);
  return useMemo(
    () => ({ toggleHide, deleteItem, addItem, moveSection, moveItem, askAi: canAskAi ? askAi : undefined }),
    [toggleHide, deleteItem, addItem, moveSection, moveItem, askAi, canAskAi]
  );
}

export type BlockActions = ReturnType<typeof useBlockActions>;
