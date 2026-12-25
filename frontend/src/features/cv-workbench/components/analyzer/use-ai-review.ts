import { useSyncExternalStore } from 'react';
import { useLocale } from 'next-intl';

import type { AiReviewResponse } from '@/contracts/ai.contract';
import type { CvContent } from '@/contracts/cv.contract';
import { askAi, useAiChoice } from '@/features/ai-credits';
import { registerWorkspaceCleanupHook } from '@/lib/workspace-store';

import { useAuthorCheck } from '../../hooks/use-author-check';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { contentForAi } from '../../lib/ai-content';
import { createReviewStore, ReviewRefusal } from '../../lib/ai-review';

const reviews = createReviewStore();
// Signing out clears the workspace; what the AI said about a CV goes with it. An account that waits
// for its author to sign in again is not the guest's.
registerWorkspaceCleanupHook((whose) => reviews.clear((owner) => whose === 'everyone' || owner.isGuest));

/** The photo says nothing to a language model, and would crowd out the text. */
const withoutPhoto = (content: CvContent): CvContent => ({
  ...content,
  personalInfo: { ...content.personalInfo, avatar: undefined },
});

/** The AI's review of the open CV. It runs on a press only: it sends personal text, and may cost a credit or money. */
export function useAiReview(builder: UseCvBuilderReturn) {
  const locale = useLocale();
  const choice = useAiChoice();
  const { cv, documentId, getOwner, targetJd, renderedPageCount } = builder;
  const checkIsAuthorHere = useAuthorCheck(getOwner);
  const docKey = documentId ?? cv.id;
  const entry = useSyncExternalStore(
    reviews.subscribe,
    () => reviews.get(docKey, getOwner()),
    () => undefined,
  );

  const run = () => {
    if (!checkIsAuthorHere()) return;
    const owner = getOwner();
    const { provider } = choice.settings;
    reviews.run(docKey, owner, { content: cv.content, targetJd, provider }, async () => {
      const content = withoutPhoto(contentForAi(cv.content));
      const body = { locale, content, targetJd, pageCount: renderedPageCount || 1 };
      const answer = await askAi<AiReviewResponse>('/ai/review', body, owner);
      if (!answer.ok) throw new ReviewRefusal(answer.failure, answer.later);
      return answer.data;
    });
  };

  return { choice, entry, run };
}
