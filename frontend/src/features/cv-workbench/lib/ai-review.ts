/**
 * @file ai-review.ts
 * @description The AI's review of each CV, kept in memory. It belongs to the CV and not to the open
 * panel: "Fix with AI" leaves the panel, and the other suggestions must still be there afterwards.
 */

import { z } from 'zod';

import { AiReviewIssueSchema, AiReviewResponseSchema, type AiProvider } from '../../../contracts/ai.contract.ts';
import type { CvContent } from '@/contracts/cv.contract';

/** The words are a language model's, so what it left out or made up is filled in. */
const ReviewSchema = AiReviewResponseSchema.extend({
  issues: z.array(
    AiReviewIssueSchema.extend({
      severity: AiReviewIssueSchema.shape.severity.catch('suggestion'),
      category: z.string().catch(''),
      section: z.string().optional().catch(undefined),
      message: z.string().catch(''),
      fixPrompt: z.string().catch(''),
    }),
  ),
});

export type AiReview = z.infer<typeof ReviewSchema>;
export type AiReviewItem = AiReview['issues'][number];

/** Throws when the answer is not a review. */
export const parseReview = (raw: unknown): AiReview => ReviewSchema.parse(raw);

export interface ReviewInput {
  content: CvContent;
  targetJd: string;
  /** The AI that was chosen for it. */
  provider: AiProvider;
}

export interface ReviewEntry {
  isRunning: boolean;
  /** The last try failed; `review` is then from an earlier one. */
  hasFailed: boolean;
  review?: AiReview;
  /** What `review` is about. */
  input?: ReviewInput;
}

export function createReviewStore() {
  let entries: Readonly<Record<string, ReviewEntry>> = {};
  const listeners = new Set<() => void>();
  let generation = 0;

  const set = (next: typeof entries) => {
    entries = next;
    listeners.forEach((listener) => listener());
  };

  return {
    get: (docKey: string): ReviewEntry | undefined => entries[docKey],
    /** Asks once at a time for a CV. `ask` is not kept: it carries the user's key. */
    run(docKey: string, input: ReviewInput, ask: () => Promise<unknown>): void {
      const before = entries[docKey];
      if (before?.isRunning) return;
      const started = generation;
      const settle = (entry: ReviewEntry) => {
        if (started === generation) set({ ...entries, [docKey]: entry });
      };
      settle({ ...before, isRunning: true, hasFailed: false });
      ask()
        .then(parseReview)
        .then(
          (review) => settle({ isRunning: false, hasFailed: false, review, input }),
          () => settle({ ...before, isRunning: false, hasFailed: true }),
        );
    },
    /** Forgets everything, answers still on their way included. */
    clear(): void {
      generation += 1;
      set({});
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** Whether the CV or the job description says something else than what was reviewed. */
export function isReviewOutdated(input: ReviewInput, content: CvContent, targetJd: string): boolean {
  if (input.targetJd !== targetJd) return true;
  return input.content !== content && JSON.stringify(input.content) !== JSON.stringify(content);
}
