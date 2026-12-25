'use client';

import { useCallback, useMemo, useState } from 'react';

import type { AiFailure } from '../lib/ai-errors';
import { askAi, type AiAnswer } from '../lib/ask-ai';
import { useAiChoice, type AiChoice } from './use-ai-choice';

type Ask = <T extends { provider?: string }>(...request: Parameters<typeof askAi>) => Promise<AiAnswer<T>>;

export interface AiRequest {
  choice: AiChoice;
  isRunning: boolean;
  /** Why the last request came to nothing. */
  failure: AiFailure | null;
  ask: Ask;
}

/** For a review or a draft: asks the chosen AI and remembers why it did not answer. */
export function useAiRequest(): AiRequest {
  const base = useAiChoice();
  const [isRunning, setRunning] = useState(false);
  const [failure, setFailure] = useState<AiFailure | null>(null);

  const choice = useMemo<AiChoice>(
    () => ({
      ...base,
      change(change) {
        base.change(change);
        // Another AI has not refused anything.
        if ('provider' in change) setFailure(null);
      },
    }),
    [base],
  );

  const ask = useCallback<Ask>(async (path, body, owner) => {
    setRunning(true);
    setFailure(null);
    const answer = await askAi(path, body, owner);
    setRunning(false);
    if (!answer.ok) {
      const { failure, later } = answer;
      setFailure(failure);
      // Unless something else was asked meanwhile.
      void later?.then((credit) => setFailure((now) => (now === failure ? { ...failure, credit } : now)));
    }
    return answer as never;
  }, []);

  return { choice, isRunning, failure, ask };
}
