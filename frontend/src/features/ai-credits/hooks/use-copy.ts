'use client';

import { useEffect, useState } from 'react';

const SHOWN_MS = 4000;

export interface CopyResult {
  value: string;
  ok: boolean;
}

/** Copies a text and says for a moment whether that worked. */
export function useCopy(): { result: CopyResult | null; copy: (value: string) => Promise<void> } {
  const [result, setResult] = useState<CopyResult | null>(null);

  useEffect(() => {
    // How to copy by hand stays until the next try.
    if (!result?.ok) return;
    const timer = setTimeout(() => setResult(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [result]);

  return {
    result,
    async copy(value) {
      try {
        await navigator.clipboard.writeText(value);
        setResult({ value, ok: true });
      } catch {
        setResult({ value, ok: false });
      }
    },
  };
}
