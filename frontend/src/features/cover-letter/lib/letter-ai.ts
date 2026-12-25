/** What a letter's draft asks the AI for, and what came back. */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { AiAnswer } from '@/features/ai-credits';
import { createDefaultCoverLetterContent } from '@/lib/workspace/seed-data';

import { splitParagraphs } from './letter-content';

/**
 * `written` are the paragraphs that earlier drafts and the template put in the letter. Those, and
 * the ones a new letter starts with, say nothing about the person, so a draft is not built on them.
 */
export function draftRequest(letter: CoverLetterDetail, jobDescription: string, written: readonly string[]) {
  const { sender, recipient, subject, paragraphs } = letter.content;
  const notTheirs = new Set([...written, ...createDefaultCoverLetterContent().paragraphs]);
  return {
    action: 'draft_cover_letter',
    candidateName: sender.fullName,
    roleTitle: subject || sender.title,
    company: recipient.company,
    jobDescription,
    text: paragraphs.filter((paragraph) => !notTheirs.has(paragraph)).join('\n\n'),
  };
}

export interface LetterAnswer {
  result?: unknown;
  provider?: string;
  /** What the server had to leave out. */
  notices?: string[];
}

export interface LetterDraft {
  paragraphs: string[];
  /** Only a part of the job post was read. */
  isShortened: boolean;
}

/** The text that takes the place of the letter's; null when there is none, and the letter stays as it is. */
export function readDraft(answer: AiAnswer<LetterAnswer>): LetterDraft | null {
  if (!answer.ok || typeof answer.data.result !== 'string') return null;
  const paragraphs = splitParagraphs(answer.data.result);
  if (paragraphs.length === 0) return null;
  return { paragraphs, isShortened: answer.data.notices?.includes('INPUT_SHORTENED') ?? false };
}
