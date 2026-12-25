import { useSyncExternalStore } from 'react';
import { useLocale } from 'next-intl';

import type { AiProvider } from '@/contracts/ai.contract';
import type { CvContent } from '@/contracts/cv.contract';
import { getByokKey, migrateLegacyApiKey } from '@/lib/ai/byok-key-store';
import { apiClient } from '@/lib/api-client';
import { ensureSession } from '@/lib/auth/ensure-session';
import {
  readScopedJson,
  registerWorkspaceCleanupHook,
  WORKSPACE_KEYS,
  writeScopedJson,
} from '@/lib/workspace-store';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { createReviewStore } from '../../lib/ai-review';

/** The server gives the AI 35 seconds and then answers without it. */
const REVIEW_TIMEOUT_MS = 45_000;

interface StoredAiSettings {
  provider?: AiProvider;
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}

const reviews = createReviewStore();
// Signing out clears the workspace; what the AI said about a CV goes with it.
registerWorkspaceCleanupHook(() => reviews.clear());

/** The chosen AI. The key is in memory only; one stored by an old version is moved there. */
function readAiConfig() {
  const saved = readScopedJson<StoredAiSettings>(WORKSPACE_KEYS.aiSettings, {});
  const { settings, migrated } = migrateLegacyApiKey(saved);
  if (migrated) writeScopedJson(WORKSPACE_KEYS.aiSettings, settings);
  const provider = settings.provider ?? 'builtin';
  const hasKey = provider === 'openai' || provider === 'gemini';
  return {
    provider,
    apiKey: hasKey ? getByokKey(provider) : '',
    model: provider === 'builtin' ? '' : (settings.model ?? ''),
    // Only where the settings show an address, so that a key never goes to a left-over one.
    baseUrl: provider === 'openai' || provider === 'ollama' ? (settings.baseUrl ?? '') : '',
  };
}

/** The photo says nothing to a language model, and would crowd out the text. */
const withoutPhoto = (content: CvContent): CvContent => ({
  ...content,
  personalInfo: { ...content.personalInfo, avatar: undefined },
});

/** The AI's review of the open CV. It runs on a press only: it sends personal text, and may cost money. */
export function useAiReview(builder: UseCvBuilderReturn) {
  const locale = useLocale();
  const { cv, documentId, targetJd, renderedPageCount } = builder;
  const docKey = documentId ?? cv.id;
  const entry = useSyncExternalStore(
    reviews.subscribe,
    () => reviews.get(docKey),
    () => undefined,
  );

  const run = () => {
    const config = readAiConfig();
    reviews.run(docKey, { content: cv.content, targetJd, provider: config.provider }, async () => {
      await ensureSession();
      return apiClient('/ai/review', {
        method: 'POST',
        timeoutMs: REVIEW_TIMEOUT_MS,
        body: { locale, content: withoutPhoto(cv.content), targetJd, pageCount: renderedPageCount || 1, ...config },
      });
    });
  };

  return { entry, run };
}
