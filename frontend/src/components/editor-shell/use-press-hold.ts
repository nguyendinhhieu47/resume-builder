'use client';

import { useEffect, type RefObject } from 'react';

import { createPressHold } from './press-hold';

/** The fields of `.shell:has(…)` in editor-shell.module.css: those that open a keyboard. */
const TEXT_FIELD =
  ":is(input:not([type='checkbox'], [type='radio'], [type='range'], [type='color'], [type='file']), textarea, [contenteditable='true'])";

/** Marks the frame with `data-press-hold` during a press that starts while someone types in it. */
export function usePressHold(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const hold = createPressHold({
      isTyping: () => root.contains(document.activeElement) && document.activeElement!.matches(TEXT_FIELD),
      // Set by hand: it has to be there before the browser moves the focus, right after this event.
      onChange: (isHeld) => root.toggleAttribute('data-press-hold', isHeld),
      later: (run) => setTimeout(run),
    });

    // On the window and first in line, because React Aria stops these events.
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    const start = (event: MouseEvent) => {
      if (event.button === 0) hold.start();
    };
    window.addEventListener('pointerdown', start, options);
    window.addEventListener('mousedown', start, options);
    for (const type of ['pointerup', 'mouseup', 'pointercancel']) {
      window.addEventListener(type, hold.end, options);
    }
    // Only the window's own: in the capture phase it would hear every field as well.
    window.addEventListener('blur', hold.end, { signal: listeners.signal });
    return () => listeners.abort();
  }, [rootRef]);
}
