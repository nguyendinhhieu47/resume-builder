'use client';

/** The changes to a letter that can be undone: paragraphs, the CV's details and the AI draft. */

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { CvDetail } from '@/contracts/cv.contract';
import { getByokKey, migrateLegacyApiKey } from '@/lib/ai/byok-key-store';
import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { getWorkspaceScope, readScopedJson, WORKSPACE_KEYS, writeScopedJson } from '@/lib/workspace-store';
import { readScopeJson } from '@/lib/workspace/work-owner';

import {
  insertParagraph,
  removeParagraph,
  senderFromCv,
  splitParagraphs,
  undoChange,
  withContent,
} from '../lib/letter-content';
import type { CoverLetterEditor } from './use-cover-letter';

const AI_TIMEOUT_MS = 90_000;

/** The CV that the owner of `scope` opened last in this browser. */
export function readActiveCv(scope = getWorkspaceScope()): CvDetail | null {
  return readScopeJson<CvDetail | null>(scope, WORKSPACE_KEYS.activeDraft, null);
}

async function requestDraft(letter: CoverLetterDetail, jobDescription: string): Promise<string[]> {
  const stored = readScopedJson<{ provider?: string; apiKey?: string }>(WORKSPACE_KEYS.aiSettings, {});
  const { settings, migrated } = migrateLegacyApiKey(stored);
  if (migrated) writeScopedJson(WORKSPACE_KEYS.aiSettings, settings);
  const provider = stored.provider || 'builtin';

  await ensureSession();
  const { sender, recipient, subject, paragraphs } = letter.content;
  const { result } = await apiClient<{ result?: unknown }>('/ai/assist', {
    method: 'POST',
    timeoutMs: AI_TIMEOUT_MS,
    body: {
      action: 'draft_cover_letter',
      candidateName: sender.fullName,
      roleTitle: subject || sender.title,
      company: recipient.company,
      jobDescription,
      text: paragraphs.join(' '),
      provider,
      apiKey: getByokKey(provider),
    },
  });
  return typeof result === 'string' ? splitParagraphs(result) : [];
}

export function useLetterActions({ change, current, notify, requireAuthor }: CoverLetterEditor) {
  const t = useTranslations('workspace.coverLetter');
  const [isDrafting, setDrafting] = useState(false);
  /** The paragraphs that the last draft replaced. */
  const [replaced, setReplaced] = useState<string[] | null>(null);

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
    setDrafting(true);
    const paragraphs = await requestDraft(session.letter, jobDescription).catch(() => []);
    if (!session.isOpen) return;
    setDrafting(false);
    if (paragraphs.length > 0) replaceParagraphs(paragraphs, t('draftDone'));
    else if (requireAuthor()) notify(t('draftFailed'), { label: t('useTemplate'), onAction: fillTemplate });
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
    isDrafting,
    draftWithAi,
    restoreReplaced: replaced ? () => replaceParagraphs(replaced, t('textRestored')) : undefined,
    addParagraph,
    deleteParagraph,
    syncFromCv,
  };
}

export type LetterActions = ReturnType<typeof useLetterActions>;
