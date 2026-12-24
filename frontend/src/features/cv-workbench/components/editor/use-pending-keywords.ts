'use client';

import { useEffect, useRef, useState, type FocusEvent } from 'react';

/**
 * The text typed into each entry's "add a keyword" field and not added yet. Leaving the field adds
 * it, and so does closing the form, so collapsing or switching away never throws it out.
 */
export function usePendingKeywords(add: (entryId: string, keyword: string) => void) {
  const [texts, setTexts] = useState<Record<string, string>>({});
  const latest = useRef({ texts, add });

  useEffect(() => {
    latest.current = { texts, add };
  }, [texts, add]);

  useEffect(
    () => () => {
      // The browser's Back closes the form with no blur event.
      const { texts: left, add: addNow } = latest.current;
      for (const [entryId, text] of Object.entries(left)) if (text.trim()) addNow(entryId, text.trim());
    },
    [],
  );

  const addPending = (entryId: string) => {
    const text = latest.current.texts[entryId]?.trim();
    if (!text) return;
    latest.current = { add, texts: { ...latest.current.texts, [entryId]: '' } };
    add(entryId, text);
    setTexts((prev) => ({ ...prev, [entryId]: '' }));
  };

  return {
    pending: texts,
    setPending: (entryId: string, text: string) => setTexts((prev) => ({ ...prev, [entryId]: text })),
    addPending,
    addOnBlur: (entryId: string, event: FocusEvent<HTMLInputElement>) => {
      // Still focused: the user only went to another window.
      if (document.activeElement !== event.currentTarget) addPending(entryId);
    },
  };
}
