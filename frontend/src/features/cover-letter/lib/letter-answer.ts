import type { AiAnswer } from '@/features/ai-credits';

import { splitParagraphs } from './letter-content.ts';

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
