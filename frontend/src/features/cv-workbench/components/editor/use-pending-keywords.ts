'use client';

import { useCallback, useEffect, useRef, useState, type FocusEvent } from 'react';

/**
 * The text typed into each entry's "add a keyword" field and not added yet. Leaving the field adds
 * it, and so does closing the form, so collapsing or switching away never throws it out.
 *
 * Leaving by a press adds it once the press is over: the list of keywords grows, and would push the
 * button being pressed away from under the pointer before the click counts.
 */
export function usePendingKeywords(add: (entryId: string, keyword: string) => void) {
  const [texts, setTexts] = useState<Record<string, string>>({});
  const latest = useRef({ texts, add });
  const isPressing = useRef(false);
  /** Entries whose field was left during the press. */
  const waiting = useRef(new Set<string>());

  useEffect(() => {
    latest.current = { texts, add };
  }, [texts, add]);

  const addPending = useCallback((entryId: string) => {
    const text = latest.current.texts[entryId]?.trim();
    if (!text) return;
    const { texts: before, add: addNow } = latest.current;
    latest.current = { add: addNow, texts: { ...before, [entryId]: '' } };
    addNow(entryId, text);
    setTexts((prev) => ({ ...prev, [entryId]: '' }));
  }, []);

  useEffect(
    // Closing may come with no blur (the browser's Back) or before the press is over. This also
    // empties the texts, so what still waits for the end of the press is not added twice.
    () => () => Object.keys(latest.current.texts).forEach(addPending),
    [addPending],
  );

  useEffect(() => {
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const start = () => {
      isPressing.current = true;
    };
    const end = () => {
      isPressing.current = false;
      // The click follows in the same task.
      setTimeout(() => {
        // A tap has its mouse events, and with them the blur, after the finger is up.
        if (isPressing.current) return;
        const left = [...waiting.current];
        waiting.current.clear();
        left.forEach(addPending);
      });
    };
    for (const type of ['pointerdown', 'mousedown']) window.addEventListener(type, start, options);
    for (const type of ['pointerup', 'pointercancel', 'mouseup']) window.addEventListener(type, end, options);
    return () => listeners.abort();
  }, [addPending]);

  return {
    pending: texts,
    setPending: (entryId: string, text: string) => setTexts((prev) => ({ ...prev, [entryId]: text })),
    addPending,
    addOnBlur: (entryId: string, event: FocusEvent<HTMLInputElement>) => {
      // Still focused: the user only went to another window.
      if (document.activeElement === event.currentTarget) return;
      if (isPressing.current) waiting.current.add(entryId);
      else addPending(entryId);
    },
  };
}
