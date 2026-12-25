'use client';

/** The changes to a letter that can be undone: paragraphs, the CV's details and the AI draft. */

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import type { CvDetail } from '@/contracts/cv.contract';
import { isTemplate, useAiRequest } from '@/features/ai-credits';
import { getWorkspaceScope, WORKSPACE_KEYS } from '@/lib/workspace-store';
import { readScopeJson } from '@/lib/workspace/work-owner';

import { draftRequest, readDraft, type LetterAnswer } from '../lib/letter-ai';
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

export function useLetterActions({ change, current, notify, requireAuthor }: CoverLetterEditor) {
  const t = useTranslations('workspace.coverLetter');
  const { choice, isRunning: isDrafting, failure, ask } = useAiRequest();
  /** The paragraphs that the last draft replaced. */
  const [replaced, setReplaced] = useState<string[] | null>(null);
  /** The last draft is from a part of the job post. */
  const [isShortened, setShortened] = useState(false);

  /** What drafts and the template put in the letter: nothing the person wrote. */
  const written = useRef<string[]>([]);
  /** The message about the last draft; its action would undo or replace a newer one. */
  const draftMessage = useRef<string | null>(null);

  const closeDraftMessage = () => {
    if (draftMessage.current) snackbars.close(draftMessage.current);
    draftMessage.current = null;
  };
  const tellDraft = (message: string, action: { label: string; onAction: () => void }) => {
    closeDraftMessage();
    draftMessage.current = notify(message, action);
  };

  // Going back swaps the two texts, so neither is ever lost.
  const replaceParagraphs = (paragraphs: string[], message: string) => {
    const before = current()?.letter.content.paragraphs;
    if (!before) return;
    change((letter) => withContent(letter, { paragraphs }));
    setReplaced(before);
    tellDraft(message, { label: t('undo'), onAction: () => replaceParagraphs(before, t('textRestored')) });
  };

  const fillIn = (paragraphs: string[], message: string) => {
    written.current.push(...paragraphs);
    replaceParagraphs(paragraphs, message);
  };

  const fillTemplate = (message = t('templateDone')) => {
    const content = current()?.letter.content;
    if (!content) return;
    const values = {
      role: content.sender.title || t('templateRole'),
      company: content.recipient.company || t('templateCompany'),
    };
    fillIn([t('template1', values), t('template2', values), t('template3', values)], message);
  };

  const draftWithAi = async (jobDescription: string) => {
    const session = current();
    // The request would start a guest session in place of the author's.
    if (!session || isDrafting || !requireAuthor()) return;
    setShortened(false);
    closeDraftMessage();
    // The server would answer with one fixed text; the template says it is one.
    const fillInstead = () => fillTemplate(t('templateNoAi'));
    if (choice.settings.provider === 'builtin' && !choice.isUndecided) return fillInstead();
    const request = draftRequest(session.letter, jobDescription, written.current);
    const answer = await ask<LetterAnswer>('/ai/assist', request, session.owner);
    if (!session.isOpen) return;
    // It turned out only now that no AI answers for this person.
    if (answer.ok && isTemplate(answer.data)) return fillInstead();
    const draft = readDraft(answer);
    if (draft) {
      setShortened(draft.isShortened);
      return fillIn(draft.paragraphs, t('draftDone'));
    }
    // The panel says what went wrong; the letter stays as it is unless the person wants the template.
    if (requireAuthor()) tellDraft(t('draftFailed'), { label: t('useTemplate'), onAction: () => fillTemplate() });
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
