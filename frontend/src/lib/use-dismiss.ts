'use client';

import { useEffect, useEffectEvent, type RefObject } from 'react';

/** Calls `onDismiss` when, while `isOpen`, the user presses or moves the focus outside `ref`. */
export function useDismiss(ref: RefObject<HTMLElement | null>, isOpen: boolean, onDismiss: () => void) {
  const dismissFrom = useEffectEvent((target: EventTarget | null) => {
    if (target instanceof Node && !ref.current?.contains(target)) onDismiss();
  });

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => dismissFrom(event.target);
    const onFocusIn = (event: FocusEvent) => dismissFrom(event.target);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [isOpen]);
}
