import { useSyncExternalStore } from 'react';
import { useLocale } from 'next-intl';

import type { CvContent } from '@/contracts/cv.contract';
import { chosenAi } from '@/lib/ai/ai-settings-store';
import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import { registerWorkspaceCleanupHook } from '@/lib/workspace-store';
import { checkAuthor } from '@/lib/workspace/work-owner';

import { useAuthorCheck } from '../../hooks/use-author-check';
import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { contentForAi } from '../../lib/ai-content';
import { createReviewStore } from '../../lib/ai-review';

/** The server gives the AI 35 seconds and then answers without it. */
const REVIEW_TIMEOUT_MS = 45_000;

const reviews = createReviewStore();
// Signing out clears the workspace; what the AI said about a CV goes with it. An account that waits
// for its author to sign in again is not the guest's.
registerWorkspaceCleanupHook((whose) => reviews.clear((owner) => whose === 'everyone' || owner.isGuest));

/** The photo says nothing to a language model, and would crowd out the text. */
const withoutPhoto = (content: CvContent): CvContent => ({
  ...content,
  personalInfo: { ...content.personalInfo, avatar: undefined },
});

/** The AI's review of the open CV. It runs on a press only: it sends personal text, and may cost money. */
export function useAiReview(builder: UseCvBuilderReturn) {
  const locale = useLocale();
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
    const config = chosenAi();
    reviews.run(docKey, owner, { content: cv.content, targetJd, provider: config.provider }, async () => {
      await ensureSession();
      checkAuthor(owner);
      return apiClient('/ai/review', {
        method: 'POST',
        timeoutMs: REVIEW_TIMEOUT_MS,
        body: { locale, content: withoutPhoto(contentForAi(cv.content)), targetJd, pageCount: renderedPageCount || 1, ...config },
      });
    });
  };

  return { entry, run };
}
