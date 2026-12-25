/**
 * @file ai-review.ts
 * @description The AI's review of each CV, kept in memory. It belongs to the CV and not to the open
 * panel: "Fix with AI" leaves the panel, and the other suggestions must still be there afterwards.
 */

import { z } from 'zod';

import { AiReviewIssueSchema, AiReviewResponseSchema, type AiProvider } from '../../../contracts/ai.contract.ts';
import type { CvContent } from '@/contracts/cv.contract';
import type { AiFailure } from '@/features/ai-credits';
import { resolveMigratedDocumentId } from '../../../lib/workspace/document-moves.ts';
import { isSamePerson, type WorkOwner } from '../../../lib/workspace/work-owner.ts';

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

/** Why there is no review, and what became of the credit. */
export class ReviewRefusal extends Error {
  readonly failure: AiFailure;

  constructor(failure: AiFailure) {
    super(failure.code);
    this.failure = failure;
  }
}

export interface ReviewEntry {
  isRunning: boolean;
  /** The last try failed; `review` is then from an earlier one. */
  hasFailed: boolean;
  /** Why, and which AI was asked: the reason says nothing about another one. */
  failure?: AiFailure & { provider: AiProvider };
  review?: AiReview;
  /** What `review` is about. */
  input?: ReviewInput;
}

interface StoredReview {
  docKey: string;
  /** Who had the CV open: nobody else sees what was said about it. */
  owner: WorkOwner;
  entry: ReviewEntry;
}

export function createReviewStore() {
  let reviews: readonly StoredReview[] = [];
  const listeners = new Set<() => void>();

  const set = (next: typeof reviews) => {
    reviews = next;
    listeners.forEach((listener) => listener());
  };
  /** Also under the id the CV had before: asking can start the session that gives it a new one. */
  const find = (docKey: string, owner: WorkOwner) => {
    const id = resolveMigratedDocumentId(docKey);
    return reviews.find((item) => resolveMigratedDocumentId(item.docKey) === id && isSamePerson(item.owner, owner));
  };

  return {
    get: (docKey: string, owner: WorkOwner): ReviewEntry | undefined => find(docKey, owner)?.entry,
    /** Asks once at a time for a CV. `ask` is not kept: it carries the user's key. */
    run(docKey: string, owner: WorkOwner, input: ReviewInput, ask: () => Promise<unknown>): void {
      const before = find(docKey, owner);
      if (before?.entry.isRunning) return;
      const running: StoredReview = { docKey, owner, entry: { ...before?.entry, isRunning: true, hasFailed: false, failure: undefined } };
      set([...reviews.filter((item) => item !== before), running]);
      // Nothing is left to settle when it was cleared meanwhile.
      const settle = (entry: ReviewEntry) =>
        set(reviews.map((item) => (item === running ? { ...running, entry } : item)));
      ask()
        .then(parseReview)
        .then(
          (review) => settle({ isRunning: false, hasFailed: false, review, input }),
          (error: unknown) => {
            const failure = error instanceof ReviewRefusal ? { ...error.failure, provider: input.provider } : undefined;
            settle({ ...before?.entry, isRunning: false, hasFailed: true, failure });
          },
        );
    },
    /** Forgets the reviews of these people, answers still on their way included. */
    clear(isGone: (owner: WorkOwner) => boolean = () => true): void {
      set(reviews.filter(({ owner }) => !isGone(owner)));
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
