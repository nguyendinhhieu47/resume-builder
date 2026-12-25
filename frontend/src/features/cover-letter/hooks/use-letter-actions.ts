'use client';

/** The changes to a letter that can be undone: paragraphs, the CV's details and the AI draft. */

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { CvDetail } from '@/contracts/cv.contract';
import { useAiRequest } from '@/features/ai-credits';
import { getWorkspaceScope, WORKSPACE_KEYS } from '@/lib/workspace-store';
import { readScopeJson } from '@/lib/workspace/work-owner';

import { readDraft, type LetterAnswer } from '../lib/letter-answer';
import {
  insertParagraph,
  removeParagraph,
  senderFromCv,
  undoChange,
  withContent,
} from '../lib/letter-content';
import type { CoverLetterEditor } from './use-cover-letter';

/** The CV that the owner of `scope` opened last in this browser. */
export function readActiveCv(scope = getWorkspaceScope()): CvDetail | null {
  return readScopeJson<CvDetail | null>(scope, WORKSPACE_KEYS.activeDraft, null);
}

function draftRequest({ content }: CoverLetterDetail, jobDescription: string) {
  const { sender, recipient, subject, paragraphs } = content;
  return {
    action: 'draft_cover_letter',
    candidateName: sender.fullName,
    roleTitle: subject || sender.title,
    company: recipient.company,
    jobDescription,
    text: paragraphs.join(' '),
  };
}

export function useLetterActions({ change, current, notify, requireAuthor }: CoverLetterEditor) {
  const t = useTranslations('workspace.coverLetter');
  const { choice, isRunning: isDrafting, failure, ask } = useAiRequest();
  /** The paragraphs that the last draft replaced. */
  const [replaced, setReplaced] = useState<string[] | null>(null);
  /** The last draft is from a part of the job post. */
  const [isShortened, setShortened] = useState(false);

  // Going back swaps the two texts, so neither is ever lost.
  const replaceParagraphs = (paragraphs: string[], message: string) => {
    const before = current()?.letter.content.paragraphs;
    if (!before) return;
    change((letter) => withContent(letter, { paragraphs }));
    setReplaced(before);
    notify(message, { label: t('undo'), onAction: () => replaceParagraphs(before, t('textRestored')) });
  };

  const fillTemplate = () => {
    const content = current()?.letter.content;
    if (!content) return;
    const values = {
      role: content.sender.title || t('templateRole'),
      company: content.recipient.company || t('templateCompany'),
    };
    replaceParagraphs(
      [t('template1', values), t('template2', values), t('template3', values)],
      t('templateDone'),
    );
  };

  const draftWithAi = async (jobDescription: string) => {
    const session = current();
    // The request would start a guest session in place of the author's.
    if (!session || isDrafting || !requireAuthor()) return;
    const request = draftRequest(session.letter, jobDescription);
    setShortened(false);
    const draft = readDraft(await ask<LetterAnswer>('/ai/assist', request, session.owner));
    if (!session.isOpen) return;
    if (draft) {
      setShortened(draft.isShortened);
      return replaceParagraphs(draft.paragraphs, t('draftDone'));
    }
    if (!requireAuthor()) return;
    // The sample is for whoever works without an AI; for the others the panel says what went wrong.
    const offer = choice.settings.provider === 'builtin' ? { label: t('useTemplate'), onAction: fillTemplate } : undefined;
    notify(t('draftFailed'), offer);
  };

  const addParagraph = () =>
    change((letter) => withContent(letter, { paragraphs: [...letter.content.paragraphs, ''] }));

  const deleteParagraph = (index: number) => {
    const text = current()?.letter.content.paragraphs[index];
    if (text === undefined) return;
    const update = (edit: (paragraphs: string[]) => string[]) =>
      change((letter) => withContent(letter, { paragraphs: edit(letter.content.paragraphs) }));
    update((paragraphs) => removeParagraph(paragraphs, index));
    // Nothing was in it, so there is nothing to bring back.
    if (!text.trim()) return;
    notify(t('paragraphRemoved', { index: index + 1 }), {
      label: t('undo'),
      onAction: () => update((paragraphs) => insertParagraph(paragraphs, index, text)),
    });
  };

  const syncFromCv = () => {
    const session = current();
    const cv = readActiveCv(session?.owner.scope());
    const person = cv?.content?.personalInfo;
    if (!session || !cv || !person) return void notify(t('syncError'));
    const before = session.letter;
    change((letter) => ({
      ...withContent(letter, { sender: senderFromCv(letter.content.sender, person) }),
      designConfig: cv.designConfig ?? letter.designConfig,
    }));
    const after = session.letter;
    notify(t('syncSuccess'), {
      label: t('undo'),
      onAction: () =>
        change((now) => ({
          ...withContent(now, { sender: undoChange(now.content.sender, after.content.sender, before.content.sender) }),
          designConfig:
            now.designConfig && after.designConfig && before.designConfig
              ? undoChange(now.designConfig, after.designConfig, before.designConfig)
              : before.designConfig,
        })),
    });
  };

  return {
    choice,
    failure,
    isDrafting,
    isShortened,
    draftWithAi,
    restoreReplaced: replaced ? () => replaceParagraphs(replaced, t('textRestored')) : undefined,
    addParagraph,
    deleteParagraph,
    syncFromCv,
  };
}

export type LetterActions = ReturnType<typeof useLetterActions>;
