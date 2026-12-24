'use client';

/** The changes to a letter that can be undone: paragraphs, the CV's details and the AI draft. */

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { CvDetail } from '@/contracts/cv.contract';
import { getByokKey, migrateLegacyApiKey } from '@/lib/ai/byok-key-store';
import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { readScopedJson, WORKSPACE_KEYS, writeScopedJson } from '@/lib/workspace-store';

import { insertParagraph, removeParagraph, senderFromCv, splitParagraphs, withContent } from '../lib/letter-content';
import type { CoverLetterEditor } from './use-cover-letter';

const AI_TIMEOUT_MS = 90_000;

export function readActiveCv(): CvDetail | null {
  return readScopedJson<CvDetail | null>(WORKSPACE_KEYS.activeDraft, null);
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

export function useLetterActions({ change, current, notify }: CoverLetterEditor) {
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
    if (!session || isDrafting) return;
    setDrafting(true);
    const paragraphs = await requestDraft(session.letter, jobDescription).catch(() => []);
    if (!session.isOpen) return;
    setDrafting(false);
    if (paragraphs.length > 0) replaceParagraphs(paragraphs, t('draftDone'));
    else notify(t('draftFailed'), { label: t('useTemplate'), onAction: fillTemplate });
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
    const before = current()?.letter;
    const cv = readActiveCv();
    const person = cv?.content?.personalInfo;
    if (!before || !cv || !person) return void notify(t('syncError'));
    const { designConfig, content } = before;
    change((letter) => ({
      ...withContent(letter, { sender: senderFromCv(letter.content.sender, person) }),
      designConfig: cv.designConfig ?? letter.designConfig,
    }));
    notify(t('syncSuccess'), {
      label: t('undo'),
      onAction: () =>
        change((letter) => ({ ...withContent(letter, { sender: content.sender }), designConfig })),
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
