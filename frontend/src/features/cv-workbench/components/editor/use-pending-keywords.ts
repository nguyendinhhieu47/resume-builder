'use client';

import { useEffect, useState, type FocusEvent } from 'react';
import { flushSync } from 'react-dom';

import type { WorkOwner } from '@/lib/workspace/work-owner';

import { createPendingKeywords } from '../../lib/pending-keywords';
import { addPendingOnLeave } from '../../lib/pending-on-leave';

const isInPanel = ({ target }: Event) => target instanceof Element && target.closest('[data-editor-panel]') !== null;

/**
 * The "add a keyword" fields of a form: what is typed there is added when its field is left, or
 * the form or the page closes, so none of these throws it out.
 */
export function usePendingKeywords(
  add: (entryId: string, keyword: string) => void,
  /** Of the open CV. */
  getOwner: () => WorkOwner,
) {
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

  useEffect(() => addPendingOnLeave(keywords, { atOnce: flushSync, getOwner }), [keywords, getOwner]);

  return {
    pending: texts,
    setPending: keywords.setText,
    addPending: keywords.add,
    addOnBlur: (entryId: string, event: FocusEvent<Element>) => {
      // Still focused: the user only went to another window.
      if (document.activeElement !== event.currentTarget) keywords.leave(entryId);
    },
  };
}
