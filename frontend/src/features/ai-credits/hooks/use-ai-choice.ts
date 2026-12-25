'use client';

import { useMemo, useSyncExternalStore } from 'react';

import type { AiSettings, AiSettingsChange } from '@/lib/ai/ai-settings';
import {
  defaultAiSettings,
  getAiSettings,
  subscribeAiSettings,
  updateAiSettings,
} from '@/lib/ai/ai-settings-store';

import { resolveProvider } from '../lib/ai-provider';
import { useCredits, type Credits } from './use-credits';

export interface AiChoice {
  /** With the AI that answers now, chosen or not. */
  settings: AiSettings;
  /** Whether the AI could still turn out to be another one: the balance is being read. */
  isUndecided: boolean;
  hasKey: boolean;
  credits: Credits;
  change: (change: AiSettingsChange) => void;
}

/** Which AI answers for this person, shared by the chat, the review and the cover letter. */
export function useAiChoice(): AiChoice {
  const saved = useSyncExternalStore(subscribeAiSettings, getAiSettings, defaultAiSettings);
  const credits = useCredits();
  const provider = resolveProvider(saved.provider, credits);
  return useMemo(
    () => ({
      settings: { ...saved, provider },
      isUndecided: credits.status === 'loading' && (!saved.provider || saved.provider === 'ezcv'),
      hasKey: saved.apiKey.trim() !== '',
      credits,
      change: updateAiSettings,
    }),
    [credits, provider, saved],
  );
}
