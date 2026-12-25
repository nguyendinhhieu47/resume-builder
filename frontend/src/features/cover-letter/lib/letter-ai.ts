/** What a letter's draft asks the AI for, and what came back. */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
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

/**
 * The paragraphs an AI wrote; `null` when none did. The server answers from rules of its own when
 * no AI could, with one fixed text about work the person may never have done.
 */
export function paragraphsFromAi(answer: { result?: unknown; provider?: unknown }): string[] | null {
  if (typeof answer.provider === 'string' && answer.provider.startsWith('builtin')) return null;
  return typeof answer.result === 'string' ? splitParagraphs(answer.result) : [];
}
