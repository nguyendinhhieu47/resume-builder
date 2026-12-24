'use client';

import { useEffect, useState, type FocusEvent } from 'react';

import { createPendingKeywords } from '../../lib/pending-keywords';

const isInPanel = ({ target }: Event) => target instanceof Element && target.closest('[data-editor-panel]') !== null;

/**
 * The "add a keyword" fields of a form: what is typed there is added when its field is left or the
 * form closes, so collapsing or switching away never throws it out.
 */
export function usePendingKeywords(add: (entryId: string, keyword: string) => void) {
  const [texts, setTexts] = useState<Readonly<Record<string, string>>>({});
  const [keywords] = useState(() =>
    createPendingKeywords({ add, onChange: setTexts, later: (run) => setTimeout(run) }),
  );

  useEffect(() => keywords.setAdd(add), [keywords, add]);

  // The browser's Back closes the form with no blur event.
  useEffect(() => keywords.addAll, [keywords]);

  useEffect(() => {
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const start = (event: Event) => keywords.pressStart(isInPanel(event));
    for (const type of ['pointerdown', 'mousedown']) window.addEventListener(type, start, options);
    for (const type of ['pointerup', 'mouseup']) window.addEventListener(type, keywords.pressEnd, options);
    window.addEventListener('pointercancel', keywords.pressCancel, options);
    return () => listeners.abort();
  }, [keywords]);

  return {
    pending: texts,
    setPending: keywords.setText,
    addPending: keywords.add,
    addOnBlur: (entryId: string, event: FocusEvent<HTMLInputElement>) => {
      // Still focused: the user only went to another window.
      if (document.activeElement !== event.currentTarget) keywords.leave(entryId);
    },
  };
}
